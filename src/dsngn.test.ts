// @vitest-environment node
import { afterEach, describe, expect, it } from "vitest";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve, sep } from "node:path";
import { generatedCSSFile } from "./config.ts";
import { runCli } from "./dsngn.ts";

// These tests run the CLI against temp app folders with the real file system, the real templates, the real master
// components and the real registry.json.

const packageDir = resolve(import.meta.dirname, "..");
const templatesDir = join(packageDir, "templates");
let appRoots: string[] = [];

afterEach(() => {
  for (const root of appRoots) rmSync(root, { recursive: true, force: true });
  appRoots = [];
});

// Writes each file under a new temp app root and returns the root. The app has the package linked into
// node_modules, the way the workspace links it, so a config that imports defineConfig loads. It has no config.
function createBareApp(files: Record<string, string> = {}): string {
  const root = mkdtempSync(join(tmpdir(), "dsngn-"));
  appRoots.push(root);
  mkdirSync(join(root, "node_modules/@thega"), { recursive: true });
  symlinkSync(packageDir, join(root, "node_modules/@thega/design-engine"), "dir");
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text, "utf-8");
  }
  return root;
}

// The config most tests use: the master copy's own imports, so the copies equal the master copy. The object is exported
// as it is, without defineConfig, so the config loads quickly.
const defaultFields = { imports: "alias", designEngineDirectory: "src/design-engine", componentsDirectory: "src/components" };
const configText = (fields: Record<string, unknown> = {}) =>
  `export default ${JSON.stringify({ ...defaultFields, ...fields })};\n`;
const atSrc = JSON.stringify({ compilerOptions: { paths: { "@/*": ["./src/*"] } } });

// The config and the tsconfig.json the default config needs, for an app at prefix, such as "apps/web/".
const setUpFiles = (prefix = "") => ({
  [`${prefix}design-engine.config.ts`]: configText(),
  [`${prefix}tsconfig.json`]: atSrc,
});

// An app with the default config and an "@/*" alias for src/. The files given replace these.
const createApp = (files: Record<string, string> = {}) => createBareApp({ ...setUpFiles(), ...files });

// The top-level entries of the app, without node_modules. A recursive readdir would follow the
// node_modules/@thega/design-engine symlink into the whole repo.
const topLevel = (root: string) => readdirSync(root).filter((name) => name !== "node_modules").sort();

// Every template file, relative to the templates folder with "/" separators, such as "styles/theme.ts".
const templateFiles = readdirSync(templatesDir, { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile())
  .map((entry) => relative(templatesDir, join(entry.parentPath, entry.name)).split(sep).join("/"))
  .filter((file) => file !== generatedCSSFile)
  .sort();

// Makes sure the templates hold a generated.css, as after a playground run. It is left in place: Git and the package
// ignore it, and removing it could delete the one a running playground dev server just wrote.
function withGeneratedCSSInTemplates(): void {
  const path = join(templatesDir, generatedCSSFile);
  if (!existsSync(path)) writeFileSync(path, "/* generated */\n", "utf-8");
}

const template = (file: string) => readFileSync(join(templatesDir, file), "utf-8");
const read = (root: string, file: string) => readFileSync(join(root, file), "utf-8");

const usageLine = "Usage: dsngn init [--imports <alias|relative>] [--design-engine-directory <path>] [--components-directory <path>]";

describe("copy templates", () => {
  it("copies index.ts, css/ and styles/ into designEngineDirectory and never writes the config", async () => {
    const root = createApp();

    const result = await runCli(["copy", "templates"], root);

    expect(result.exitCode).toBe(0);
    expect(templateFiles).toEqual(expect.arrayContaining(["index.ts", "css/main.css", "styles/theme.ts"]));
    for (const file of templateFiles) expect(read(root, `src/design-engine/${file}`)).toBe(template(file));
    expect(read(root, "design-engine.config.ts")).toBe(configText());
    expect(result.output).not.toContain("design-engine.config.ts");
  });

  it("leaves out a generated.css that a playground run left in the templates", async () => {
    withGeneratedCSSInTemplates();
    const root = createApp();

    const result = await runCli(["copy", "templates"], root);

    expect(result.exitCode).toBe(0);
    expect(existsSync(join(root, "src/design-engine/css/generated.css"))).toBe(false);
    expect(result.output).not.toContain("generated.css");
  });

  it("prints the copied files and the next steps", async () => {
    const root = createApp();

    const { output } = await runCli(["copy", "templates"], root);

    expect(output).toContain("src/design-engine/styles/theme.ts");
    expect(output).toContain("designEnginePlugin()");
    expect(output).toContain("src/design-engine/css/main.css");
  });

  it("copies into the config's designEngineDirectory and keeps the config unchanged", async () => {
    const config = configText({ imports: "relative", designEngineDirectory: "app/look" });
    const root = createApp({ "design-engine.config.ts": config });

    const result = await runCli(["copy", "templates"], root);

    expect(result.exitCode).toBe(0);
    expect(read(root, "design-engine.config.ts")).toBe(config);
    expect(read(root, "app/look/styles/theme.ts")).toBe(template("styles/theme.ts"));
    expect(existsSync(join(root, "src/design-engine"))).toBe(false);
    expect(result.output).toContain("  app/look/styles/theme.ts\n");
  });

  it("keeps template files the app already has, copies the missing ones and lists the kept ones", async () => {
    const root = createApp({ "src/design-engine/styles/theme.ts": "// my theme\n" });

    const result = await runCli(["copy", "templates"], root);

    expect(result.exitCode).toBe(0);
    expect(read(root, "src/design-engine/styles/theme.ts")).toBe("// my theme\n");
    for (const file of templateFiles.filter((file) => file !== "styles/theme.ts")) {
      expect(read(root, `src/design-engine/${file}`)).toBe(template(file));
    }
    expect(result.output).toContain("Kept these files, which already exist:\n  src/design-engine/styles/theme.ts");
    expect(result.output).toContain("dsngn diff templates");
    expect(result.output).toContain("dsngn copy templates --force");
    expect(result.output).toContain("designEnginePlugin()");
  });

  it("says nothing was copied when the app has every template file", async () => {
    const root = createApp();
    await runCli(["copy", "templates"], root);

    const result = await runCli(["copy", "templates"], root);

    expect(result.exitCode).toBe(0);
    expect(result.output).toContain("No template files were copied");
    expect(result.output).not.toContain("Copied the Design Engine templates");
  });

  it("rejects a designEngineDirectory that is the app root", async () => {
    const root = createApp({ "design-engine.config.ts": configText({ designEngineDirectory: "." }) });

    const result = await runCli(["copy", "templates"], root);

    expect(result.exitCode).toBe(1);
    expect(result.errors).toContain("designEngineDirectory \".\" is the app root");
    expect(existsSync(join(root, "index.ts"))).toBe(false);
  });

  it("rejects a designEngineDirectory outside the app root and writes nothing outside it", async () => {
    const root = createApp({
      "design-engine.config.ts": configText({ imports: "relative", designEngineDirectory: "../outside" }),
    });

    const result = await runCli(["copy", "templates"], root);

    expect(result.exitCode).toBe(1);
    expect(result.errors).toContain("designEngineDirectory \"../outside\" is outside the app root");
    expect(existsSync(join(root, "../outside"))).toBe(false);
  });

  it("tells the user to install the package when the config can't import it", async () => {
    const root = createApp({
      "design-engine.config.ts": [
        "import { defineConfig } from \"@thega/design-engine\";",
        "export default defineConfig({",
        "  imports: \"relative\",",
        "  designEngineDirectory: \"src/design-engine\",",
        "  componentsDirectory: \"src/components\",",
        "});",
        "",
      ].join("\n"),
    });
    rmSync(join(root, "node_modules"), { recursive: true });

    const result = await runCli(["copy", "templates"], root);

    expect(result.exitCode).toBe(1);
    expect(result.errors).toContain("doesn't have it installed. Run `pnpm add @thega/design-engine`");
    expect(existsSync(join(root, "src/design-engine"))).toBe(false);
  });
});

describe("copy templates --force", () => {
  it("refreshes every template file and keeps the config unchanged", async () => {
    const root = createApp({
      "src/design-engine/styles/theme.ts": "// my theme\n",
      "src/design-engine/index.ts": "// my barrel\n",
    });

    const result = await runCli(["copy", "templates", "--force"], root);

    expect(result.exitCode).toBe(0);
    for (const file of templateFiles) expect(read(root, `src/design-engine/${file}`)).toBe(template(file));
    expect(read(root, "design-engine.config.ts")).toBe(configText());
    expect(result.output).not.toContain("Kept these files");
  });

  it("lists the files it overwrote apart from the ones it copied", async () => {
    const root = createApp({
      "src/design-engine/styles/theme.ts": "// my theme\n",
      "src/design-engine/index.ts": "// my barrel\n",
    });

    const { output } = await runCli(["copy", "templates", "--force"], root);

    const [copiedPart, overwrittenPart] = output.split("Overwrote these files with the current templates:");
    expect(overwrittenPart).toBeDefined();
    expect(overwrittenPart).toContain("  src/design-engine/index.ts\n  src/design-engine/styles/theme.ts\n");
    expect(copiedPart).toContain("Copied the Design Engine templates into src/design-engine:");
    expect(copiedPart).toContain("  src/design-engine/css/main.css");
    expect(copiedPart).not.toContain("styles/theme.ts");
    expect(copiedPart).not.toContain("  src/design-engine/index.ts");
  });

  it("lists only overwritten files when the app has every template file", async () => {
    const root = createApp();
    await runCli(["copy", "templates"], root);

    const { output } = await runCli(["copy", "templates", "--force"], root);

    expect(output).toContain("Overwrote these files with the current templates:");
    expect(output).not.toContain("Copied the Design Engine templates");
    expect(output).not.toContain("No template files were copied");
  });

  it("accepts --force before the target", async () => {
    const root = createApp({ "src/design-engine/styles/theme.ts": "// my theme\n" });

    const result = await runCli(["copy", "--force", "templates"], root);

    expect(result.exitCode).toBe(0);
    expect(read(root, "src/design-engine/styles/theme.ts")).toBe(template("styles/theme.ts"));
  });
});

describe("no config", () => {
  it.each([
    [["copy", "templates"]],
    [["copy", "templates", "--force"]],
    [["copy", "components"]],
    [["copy", "buttons"]],
    [["diff", "templates"]],
    [["diff", "components"]],
    [["diff", "buttons"]],
    [["copy", "templates", "buttons"]],
  ])("%j fails, says to run dsngn init and writes nothing", async (args) => {
    const root = createBareApp();

    const result = await runCli(args, root);

    expect(result.exitCode).toBe(1);
    expect(result.output).toBe("");
    expect(result.errors).toBe(
      "dsngn: the app has no design-engine.config.ts. Run `pnpm exec dsngn init` first, then run "
      + `\`pnpm exec dsngn ${args.join(" ")}\` again.\n`,
    );
    expect(topLevel(root)).toEqual([]);
  });
});

describe("diff templates", () => {
  it("prints a unified diff after a copied template is edited", async () => {
    const root = createApp();
    await runCli(["copy", "templates"], root);
    const theme = read(root, "src/design-engine/styles/theme.ts");
    const firstLine = theme.split("\n")[0];
    writeFileSync(join(root, "src/design-engine/styles/theme.ts"), theme.replace(firstLine, "// my edit"), "utf-8");

    const result = await runCli(["diff", "templates"], root);

    expect(result.exitCode).toBe(0);
    expect(result.output).toContain("--- src/design-engine/styles/theme.ts");
    expect(result.output).toContain("+++ templates/styles/theme.ts");
    expect(result.output).toContain("@@ -1,");
    expect(result.output).toContain("-// my edit");
    expect(result.output).toContain(`+${firstLine}`);
    expect(result.output).not.toContain("styles/base.ts");
  });

  it("says when every copy matches the templates", async () => {
    const root = createApp();
    await runCli(["copy", "templates"], root);

    const result = await runCli(["diff", "templates"], root);

    expect(result.exitCode).toBe(0);
    expect(result.output).toContain("match the current templates");
  });

  it("ignores CRLF line endings in the app's copies", async () => {
    const root = createApp();
    await runCli(["copy", "templates"], root);
    const theme = read(root, "src/design-engine/styles/theme.ts");
    writeFileSync(join(root, "src/design-engine/styles/theme.ts"), theme.replaceAll("\n", "\r\n"), "utf-8");

    const result = await runCli(["diff", "templates"], root);

    expect(result.output).toContain("match the current templates");
  });

  it("lists a template file the app doesn't have and ignores files only the app has", async () => {
    const root = createApp();
    await runCli(["copy", "templates"], root);
    rmSync(join(root, "src/design-engine/css/preflight.css"));
    writeFileSync(join(root, "src/design-engine/css/generated.css"), "a{}\n", "utf-8");

    const result = await runCli(["diff", "templates"], root);

    expect(result.output).toContain("Missing: src/design-engine/css/preflight.css\n");
    expect(result.output).not.toContain("generated.css");
  });

  it("ignores a generated.css that a playground run left in the templates", async () => {
    withGeneratedCSSInTemplates();
    const root = createApp();
    await runCli(["copy", "templates"], root);

    const result = await runCli(["diff", "templates"], root);

    expect(result.output).toBe("The copies in src/design-engine match the current templates.\n");
  });

  it("never writes to the app", async () => {
    const root = createApp({ "src/design-engine/index.ts": "// mine\n" });

    await runCli(["diff", "templates"], root);

    expect(read(root, "src/design-engine/index.ts")).toBe("// mine\n");
    expect(read(root, "design-engine.config.ts")).toBe(configText());
    expect(existsSync(join(root, "src/design-engine/styles"))).toBe(false);
  });

  it("tells the user to run copy templates when there is no Design Engine folder", async () => {
    const root = createApp();

    const result = await runCli(["diff", "templates"], root);

    expect(result.exitCode).toBe(1);
    expect(result.errors).toContain("dsngn: the Design Engine folder");
    expect(result.errors).toContain("dsngn copy templates");
  });
});

// The master components and registry.json, which the component targets copy and compare.
const componentsDir = join(packageDir, "components");
const registry = JSON.parse(readFileSync(join(packageDir, "registry.json"), "utf-8")) as {
  components: Record<string, { files: string[]; sharedFiles: string[] }>;
};
const componentNames = Object.keys(registry.components).sort();
const sharedFiles = [...new Set(componentNames.flatMap((name) => registry.components[name].sharedFiles))].sort();

// An app with the Design Engine set up, as `copy templates` leaves it, but without copying every template.
const appWithDesignEngine = (files: Record<string, string> = {}) =>
  createApp({ "src/design-engine/index.ts": "export {};\n", ...files });

// Every file under the app's src/components, relative to it with "/" separators, such as "buttons/Button.tsx".
function componentFilesIn(root: string): string[] {
  const dir = join(root, "src/components");
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => relative(dir, join(entry.parentPath, entry.name)).split(sep).join("/"))
    .sort();
}

const master = (file: string) => readFileSync(join(componentsDir, file), "utf-8");
const copy = (root: string, file: string) => read(root, `src/components/${file}`);

const buttonsFiles = ["buttons/BUTTONS.md", "buttons/Button.styles.ts", "buttons/Button.tsx"];
const linksFiles = ["links/ButtonLink.tsx", "links/LINKS.md", "links/Link.tsx"];

// An app with the named components copied in, as `copy` leaves it.
async function appWith(...names: string[]): Promise<string> {
  const root = appWithDesignEngine();
  await runCli(["copy", ...names], root);
  return root;
}

// Replaces the first occurrence of a text in one of the app's copies.
function editCopy(root: string, file: string, from: string, to: string) {
  const text = copy(root, file);
  expect(text).toContain(from);
  writeFileSync(join(root, "src/components", file), text.replace(from, to), "utf-8");
}

describe("copy <component>", () => {
  it("copies the component, the components it depends on and its shared files into src/components", async () => {
    const root = appWithDesignEngine();

    const result = await runCli(["copy", "links"], root);

    expect(result.exitCode).toBe(0);
    expect(result.errors).toBe("");
    expect(componentFilesIn(root)).toEqual([...buttonsFiles, "index.tsx", ...linksFiles, "types.ts"].sort());
    for (const file of componentFilesIn(root).filter((file) => file !== "index.tsx")) {
      expect(copy(root, file)).toBe(master(file));
    }
    expect(result.output).toContain("Copied into src/components:");
    for (const file of [...buttonsFiles, ...linksFiles, "types.ts"]) expect(result.output).toContain(`  src/components/${file}\n`);
  });

  it("copies the components they depend on transitively, and their docs but not their tests", async () => {
    const root = appWithDesignEngine();

    await runCli(["copy", "inputs", "tables"], root);

    const files = componentFilesIn(root);
    expect(files).toEqual(expect.arrayContaining([
      "inputs/TEXT_INPUT.md",
      "field-wrappers/FieldWrapper.tsx",
      "checkboxes/Checkbox.tsx",
      "buttons/Button.tsx",
      "utils.ts",
    ]));
    expect(files.filter((file) => file.includes(".test."))).toEqual([]);
  });

  it("keeps files the app already has, lists them and copies the rest", async () => {
    const root = appWithDesignEngine({
      "src/components/buttons/Button.tsx": "// my button\n",
      "src/components/types.ts": "// mine\n",
    });

    const result = await runCli(["copy", "links"], root);

    expect(result.exitCode).toBe(0);
    expect(copy(root, "buttons/Button.tsx")).toBe("// my button\n");
    expect(copy(root, "types.ts")).toBe("// mine\n");
    expect(copy(root, "links/Link.tsx")).toBe(master("links/Link.tsx"));
    expect(copy(root, "buttons/BUTTONS.md")).toBe(master("buttons/BUTTONS.md"));
    expect(result.output).toContain(
      "Kept these files, which the app already has:\n  src/components/buttons/Button.tsx\n  src/components/types.ts\n",
    );
    // buttons/Button.tsx belongs to buttons, and types.ts is shared by buttons and links.
    expect(result.output).toContain("Run `pnpm exec dsngn diff buttons links` to see how they differ from the master copy");
  });

  it("exits 1 and writes nothing when the designEngineDirectory folder doesn't exist", async () => {
    const root = createApp();

    const result = await runCli(["copy", "links"], root);

    expect(result.exitCode).toBe(1);
    expect(componentFilesIn(root)).toEqual([]);
    expect(result.output).toBe("");
    expect(result.errors).toBe(
      "dsngn: the Design Engine folder \"src/design-engine\" doesn't exist, so no components were copied. The components "
      + "import their styles from it.\nRun `pnpm exec dsngn copy templates` to copy the templates into it, then run "
      + "`pnpm exec dsngn copy links` again.\n",
    );
  });
});

describe("copy <component> --force", () => {
  it("overwrites only the named components' own files, and keeps a customized dependency and shared file", async () => {
    const root = await appWith("links");
    editCopy(root, "links/Link.tsx", "export", "// my link\nexport");
    editCopy(root, "buttons/Button.tsx", "export", "// my button\nexport");
    editCopy(root, "types.ts", "export", "// my types\nexport");

    const result = await runCli(["copy", "links", "--force"], root);

    expect(result.exitCode).toBe(0);
    for (const file of linksFiles) expect(copy(root, file)).toBe(master(file));
    expect(copy(root, "buttons/Button.tsx")).toContain("// my button");
    expect(copy(root, "types.ts")).toContain("// my types");
    expect(result.output).toContain(`Overwrote these files with the master copy:\n${linksFiles.map((file) => `  src/components/${file}\n`).join("")}`);
    expect(result.output).toContain(
      "Kept these files, which the app already has:\n"
      + `${[...buttonsFiles, "types.ts"].map((file) => `  src/components/${file}\n`).join("")}`,
    );
  });

  it("copies dependencies and shared files the app doesn't have", async () => {
    const root = appWithDesignEngine({ "src/components/links/Link.tsx": "// my link\n" });

    await runCli(["copy", "links", "--force"], root);

    expect(copy(root, "links/Link.tsx")).toBe(master("links/Link.tsx"));
    for (const file of [...buttonsFiles, "types.ts"]) expect(copy(root, file)).toBe(master(file));
  });

  it("refreshes a dependency when it is named too", async () => {
    const root = await appWith("links");
    editCopy(root, "buttons/Button.tsx", "export", "// my button\nexport");
    editCopy(root, "types.ts", "export", "// my types\nexport");

    await runCli(["copy", "links", "buttons", "--force"], root);

    expect(copy(root, "buttons/Button.tsx")).toBe(master("buttons/Button.tsx"));
    expect(copy(root, "types.ts")).toContain("// my types");
  });
});

describe("copy components", () => {
  it("copies every registry component and every shared file", async () => {
    const root = appWithDesignEngine();

    const result = await runCli(["copy", "components"], root);

    expect(result.exitCode).toBe(0);
    const expected = componentNames.flatMap((name) => registry.components[name].files);
    expect(componentFilesIn(root)).toEqual([...expected, ...sharedFiles, "index.tsx"].sort());
    for (const file of [...expected, ...sharedFiles]) expect(copy(root, file)).toBe(master(file));
  });

  it("keeps files the app already has, including the shared files", async () => {
    const root = appWithDesignEngine({
      "src/components/buttons/Button.tsx": "// my button\n",
      "src/components/utils.ts": "// my utils\n",
    });

    const result = await runCli(["copy", "components"], root);

    expect(copy(root, "buttons/Button.tsx")).toBe("// my button\n");
    expect(copy(root, "utils.ts")).toBe("// my utils\n");
    expect(copy(root, "modals/Modal.tsx")).toBe(master("modals/Modal.tsx"));
    expect(result.output).toContain("Kept these files, which the app already has:\n  src/components/buttons/Button.tsx\n  src/components/utils.ts\n");
  });

  it("names `components` in the hints for the files it kept, instead of listing every component", async () => {
    const root = appWithDesignEngine({ "src/components/buttons/Button.tsx": "// my button\n" });

    const result = await runCli(["copy", "components"], root);

    expect(result.output).toContain(
      "Run `pnpm exec dsngn diff components` to see how they differ from the master copy, or\n"
      + "`pnpm exec dsngn copy components --force` to overwrite them.\n",
    );
    expect(result.output).not.toContain("dsngn diff buttons");
    expect(result.output).not.toContain("Only `pnpm exec dsngn copy components --force`");
  });

  it("with --force overwrites every component file and every shared file", async () => {
    const root = await appWith("components");
    editCopy(root, "buttons/Button.tsx", "export", "// my button\nexport");
    editCopy(root, "types.ts", "export", "// my types\nexport");
    editCopy(root, "utils.ts", "export", "// my utils\nexport");

    const result = await runCli(["copy", "components", "--force"], root);

    expect(result.exitCode).toBe(0);
    for (const file of ["buttons/Button.tsx", "types.ts", "utils.ts"]) expect(copy(root, file)).toBe(master(file));
    expect(result.output).not.toContain("Kept these files");
  });
});

describe("copy and the app's npm packages", () => {
  // An app with the Design Engine set up and this package.json.
  type PackageJson = Partial<Record<
    "dependencies" | "devDependencies" | "peerDependencies" | "optionalDependencies",
    Record<string, string>
  >>;
  const appWithPackages = (packageJson: PackageJson) =>
    appWithDesignEngine({ "package.json": JSON.stringify({ name: "app", ...packageJson }, null, 2) });
  const solid = { "solid-js": "^2.0.0", "@solidjs/web": "^2.0.0" };

  // A pnpm workspace with this root package.json, and the app at apps/web with its own package.json. Returns the app.
  const appInWorkspace = (rootPackageJson: PackageJson, appPackageJson: PackageJson) => {
    const root = createApp({
      "pnpm-workspace.yaml": "packages:\n  - apps/*\n",
      "package.json": JSON.stringify({ name: "workspace", private: true, ...rootPackageJson }),
      "apps/web/package.json": JSON.stringify({ name: "web", ...appPackageJson }),
      ...setUpFiles("apps/web/"),
      "apps/web/src/design-engine/index.ts": "export {};\n",
    });
    return join(root, "apps/web");
  };

  it("warns about a package the app lacks with the install command, copies the files anyway and exits 0", async () => {
    const root = appWithPackages({ dependencies: solid });

    const result = await runCli(["copy", "tables"], root);

    expect(result.exitCode).toBe(0);
    expect(result.errors).toBe("");
    expect(result.output).toContain([
      "Warning: the copied components import npm packages that the app's package.json doesn't list:",
      "  solid-icons, imported by tables",
      "Run `pnpm add solid-icons` in the app to install them.",
    ].join("\n"));
    expect(copy(root, "tables/Table.tsx")).toBe(master("tables/Table.tsx"));
  });

  it.each([
    ["dependencies", { dependencies: { ...solid, "solid-icons": "^1.1.0" } }],
    ["devDependencies", { devDependencies: { ...solid, "solid-icons": "^1.1.0" } }],
    ["dependencies and devDependencies", { dependencies: solid, devDependencies: { "solid-icons": "^1.1.0" } }],
    ["dependencies and peerDependencies", { dependencies: solid, peerDependencies: { "solid-icons": "^1.1.0" } }],
    ["dependencies and optionalDependencies", { dependencies: solid, optionalDependencies: { "solid-icons": "^1.1.0" } }],
  ])("doesn't warn when the app has every package in %s", async (_, packageJson) => {
    const result = await runCli(["copy", "tables"], appWithPackages(packageJson));

    expect(result.exitCode).toBe(0);
    expect(result.output).not.toContain("Warning");
    expect(result.output).not.toContain("pnpm add");
  });

  it("doesn't warn about packages the pnpm workspace root lists", async () => {
    const app = appInWorkspace({ devDependencies: { "solid-icons": "^1.1.0" } }, { dependencies: solid });

    const result = await runCli(["copy", "tables"], app);

    expect(result.exitCode).toBe(0);
    expect(result.output).not.toContain("Warning");
    expect(copy(app, "tables/Table.tsx")).toBe(master("tables/Table.tsx"));
  });

  it("warns about a package neither the app nor the pnpm workspace root lists", async () => {
    const result = await runCli(["copy", "tables"], appInWorkspace({ dependencies: { "solid-js": "^2.0.0" } }, {}));

    expect(result.exitCode).toBe(0);
    expect(result.output).toContain([
      "Warning: the copied components import npm packages that neither the app's package.json nor the workspace root's lists:",
      "  @solidjs/web, imported by buttons, checkboxes, tables",
      "  solid-icons, imported by tables",
      "Run `pnpm add @solidjs/web solid-icons` in the app to install them.",
    ].join("\n"));
  });

  it.each([
    ["has no package.json", {}],
    ["has a package.json that isn't valid JSON", { "package.json": "{ not json" }],
  ])("still checks the app's package.json when the pnpm workspace root %s", async (_, rootFiles) => {
    const root = createBareApp({
      "pnpm-workspace.yaml": "packages:\n  - apps/*\n",
      ...rootFiles,
      "apps/web/package.json": JSON.stringify({ dependencies: solid }),
      ...setUpFiles("apps/web/"),
      "apps/web/src/design-engine/index.ts": "export {};\n",
    });

    const result = await runCli(["copy", "tables"], join(root, "apps/web"));

    expect(result.exitCode).toBe(0);
    expect(result.output).toContain([
      "  solid-icons, imported by tables",
      "Run `pnpm add solid-icons` in the app to install them.",
    ].join("\n"));
  });

  it("says it couldn't check the app's package.json that isn't an object even when the workspace root lists every package", async () => {
    const root = createApp({
      "pnpm-workspace.yaml": "packages:\n  - apps/*\n",
      "package.json": JSON.stringify({ dependencies: { ...solid, "solid-icons": "^1.1.0" } }),
      "apps/web/package.json": "[]",
      ...setUpFiles("apps/web/"),
      "apps/web/src/design-engine/index.ts": "export {};\n",
    });

    const result = await runCli(["copy", "tables"], join(root, "apps/web"));

    expect(result.exitCode).toBe(0);
    expect(result.output).toContain("Warning: the app's package.json isn't a valid JSON object");
    expect(result.output).toContain("  solid-icons, imported by tables\n");
  });

  it("checks only its own package.json when the app is the workspace root", async () => {
    const root = appWithDesignEngine({
      "pnpm-workspace.yaml": "packages:\n  - packages/*\n",
      "package.json": JSON.stringify({ dependencies: solid }),
    });

    const result = await runCli(["copy", "tables"], root);

    expect(result.output).toContain([
      "Warning: the copied components import npm packages that the app's package.json doesn't list:",
      "  solid-icons, imported by tables",
    ].join("\n"));
  });

  it("includes the packages of the components copied as dependencies, and names every component that imports each", async () => {
    const result = await runCli(["copy", "tables"], appWithPackages({ dependencies: { "solid-js": "^2.0.0" } }));

    expect(result.output).toContain([
      "  @solidjs/web, imported by buttons, checkboxes, tables",
      "  solid-icons, imported by tables",
      "Run `pnpm add @solidjs/web solid-icons` in the app to install them.",
    ].join("\n"));
  });

  it("checks the packages of dependencies the app already has", async () => {
    const root = appWithDesignEngine({
      "package.json": JSON.stringify({ dependencies: { "solid-js": "^2.0.0" } }),
      "src/components/buttons/Button.tsx": "// my button\n",
    });

    const result = await runCli(["copy", "links"], root);

    expect(copy(root, "buttons/Button.tsx")).toBe("// my button\n");
    expect(result.output).toContain("  @solidjs/web, imported by buttons, links\n");
  });

  it("warns with copy components too", async () => {
    const result = await runCli(["copy", "components"], appWithPackages({ dependencies: solid }));

    expect(result.exitCode).toBe(0);
    expect(result.output).toContain("  solid-icons, imported by modals, tables, theme-picker\nRun `pnpm add solid-icons` in the app to install them.");
  });

  it("warns about every package when the app has no package.json", async () => {
    const result = await runCli(["copy", "buttons"], appWithDesignEngine());

    expect(result.exitCode).toBe(0);
    expect(result.output).toContain([
      "Warning: the app has no package.json, and the copied components import these npm packages:",
      "  @solidjs/web, imported by buttons",
      "  solid-js, imported by buttons",
      "Run `pnpm add @solidjs/web solid-js` in the app to install them.",
    ].join("\n"));
  });

  // The config loads through Vite, which reads the app's package.json, so a package.json that isn't valid JSON stops
  // every command. One that is valid JSON but not an object only stops the package check.
  it("fails and copies nothing when package.json isn't valid JSON, naming the file", async () => {
    const root = appWithDesignEngine({ "package.json": "{ not json" });

    const result = await runCli(["copy", "buttons"], root);

    expect(result.exitCode).toBe(1);
    expect(result.output).toBe("");
    expect(result.errors).toContain(join(root, "package.json"));
    expect(result.errors.endsWith("Then run `pnpm exec dsngn copy buttons` again.\n")).toBe(true);
    expect(componentFilesIn(root)).toEqual([]);
  });

  it.each([
    ["is JSON null", "null"],
    ["is a JSON array", "[]"],
  ])("says it couldn't check the packages when package.json %s, and still copies", async (_, packageJson) => {
    const root = appWithDesignEngine({ "package.json": packageJson });

    const result = await runCli(["copy", "buttons"], root);

    expect(result.exitCode).toBe(0);
    expect(result.output).toContain([
      "Warning: the app's package.json isn't a valid JSON object, so dsngn couldn't check whether the app has these",
      "npm packages, which the copied components import:",
      "  @solidjs/web, imported by buttons",
      "  solid-js, imported by buttons",
      "Fix package.json, then run this command again to check them. It keeps the files it already copied.",
    ].join("\n"));
    expect(result.output).not.toContain("pnpm add");
    expect(copy(root, "buttons/Button.tsx")).toBe(master("buttons/Button.tsx"));
  });

  it("doesn't check packages for copy templates", async () => {
    const result = await runCli(["copy", "templates"], createApp());

    expect(result.output).not.toContain("Warning");
    expect(result.output).not.toContain("pnpm add");
  });
});

// The barrel lets pages import any component from "@/components", as the components' docs do.
describe("copy and the barrel", () => {
  it("creates src/components/index.tsx with a re-export of each component file it copied", async () => {
    const root = appWithDesignEngine();

    const { output } = await runCli(["copy", "links"], root);

    expect(copy(root, "index.tsx")).toBe([
      "export * from \"./buttons/Button\";",
      "export * from \"./links/ButtonLink\";",
      "export * from \"./links/Link\";",
      "",
    ].join("\n"));
    expect(output).toContain([
      "Re-exported from src/components/index.tsx:",
      "  export * from \"./buttons/Button\";",
      "  export * from \"./links/ButtonLink\";",
      "  export * from \"./links/Link\";",
      "",
    ].join("\n"));
  });

  it("adds the missing re-exports to the app's barrel, and keeps what the barrel already has", async () => {
    const barrel = "// my barrel\nexport { Button } from \"./buttons/Button\";\nexport { CardPage } from \"./cards/CardPage\";";
    const root = appWithDesignEngine({ "src/components/index.tsx": barrel });

    await runCli(["copy", "links"], root);

    expect(copy(root, "index.tsx")).toBe(
      `${barrel}\nexport * from "./links/ButtonLink";\nexport * from "./links/Link";\n`,
    );
  });

  it("re-exports only the components in the command and the components they depend on", async () => {
    const root = await appWith("modals");
    writeFileSync(join(root, "src/components/index.tsx"), "", "utf-8");

    await runCli(["copy", "links"], root);

    expect(copy(root, "index.tsx")).toBe(
      "export * from \"./buttons/Button\";\nexport * from \"./links/ButtonLink\";\nexport * from \"./links/Link\";\n",
    );
  });

  it("uses the app's index.ts when it has one", async () => {
    const root = appWithDesignEngine({ "src/components/index.ts": "" });

    await runCli(["copy", "modals"], root);

    expect(copy(root, "index.ts")).toBe("export * from \"./modals/Modal\";\n");
    expect(existsSync(join(root, "src/components/index.tsx"))).toBe(false);
  });

  it("changes nothing and says nothing about the barrel when it already re-exports everything", async () => {
    const root = await appWith("buttons");
    const before = copy(root, "index.tsx");

    const { output } = await runCli(["copy", "buttons"], root);

    expect(copy(root, "index.tsx")).toBe(before);
    expect(output).not.toContain("Re-exported");
  });
});

describe("diff <component>", () => {
  it("shows a change to a copy as a unified diff, in the same format as diff templates", async () => {
    const root = await appWith("buttons");
    const line = master("buttons/Button.tsx").split("\n").find((text) => text.includes("export function Button"))!;
    editCopy(root, "buttons/Button.tsx", line, "// my change");

    const result = await runCli(["diff", "buttons"], root);

    expect(result.exitCode).toBe(0);
    expect(result.output.startsWith(
      "Lines starting with \"-\" are in your copy, and lines starting with \"+\" are in the master copy.\n"
      + "Merge the changes you want by hand.\n\n",
    )).toBe(true);
    expect(result.output).toContain("--- src/components/buttons/Button.tsx\n+++ components/buttons/Button.tsx\n@@ -");
    expect(result.output).toContain("\n-// my change\n");
    expect(result.output).toContain(`\n+${line}\n`);
    expect(result.output).not.toContain("Button.styles.ts");
  });

  it("says when the copies match the master copy", async () => {
    const root = await appWith("buttons");

    const result = await runCli(["diff", "buttons"], root);

    expect(result).toEqual({ exitCode: 0, output: "The app's copies of buttons match the master copy.\n", errors: "" });
  });

  it("compares the component's shared files too, but not the components it depends on", async () => {
    const root = await appWith("links");
    editCopy(root, "types.ts", "export", "// my change\nexport");
    editCopy(root, "buttons/Button.tsx", "export", "// my change\nexport");

    const { output } = await runCli(["diff", "links"], root);

    expect(output).toContain("--- src/components/types.ts\n+++ components/types.ts\n");
    expect(output).not.toContain("buttons/Button.tsx");
  });

  it("lists master files the app's copy is missing", async () => {
    const root = await appWith("buttons");
    rmSync(join(root, "src/components/buttons/BUTTONS.md"));

    const { output } = await runCli(["diff", "buttons"], root);

    expect(output).toContain("Missing: src/components/buttons/BUTTONS.md\n");
  });

  it("says on stderr when the app doesn't have a named component, still shows the others' changes, and exits 1", async () => {
    const root = await appWith("buttons");
    editCopy(root, "buttons/Button.tsx", "export", "// my change\nexport");

    const result = await runCli(["diff", "buttons", "modals"], root);

    expect(result.exitCode).toBe(1);
    expect(result.output).toContain("\n-// my change\n");
    expect(result.output).not.toContain("modals");
    expect(result.errors).toBe(
      "dsngn: the app doesn't have modals, so it wasn't compared. Run `pnpm exec dsngn copy modals` to copy it.\n",
    );
  });
});

describe("diff components", () => {
  it("shows changes in every component the app has and its shared files, and skips the ones it doesn't have", async () => {
    const root = await appWith("links", "modals");
    editCopy(root, "links/Link.tsx", "export", "// link change\nexport");
    editCopy(root, "modals/Modal.tsx", "export", "// modal change\nexport");
    editCopy(root, "types.ts", "export", "// types change\nexport");

    const result = await runCli(["diff", "components"], root);

    expect(result.exitCode).toBe(0);
    expect(result.errors).toBe("");
    expect(result.output).toContain("--- src/components/links/Link.tsx\n");
    expect(result.output).toContain("--- src/components/modals/Modal.tsx\n");
    expect(result.output).toContain("--- src/components/types.ts\n");
    expect(result.output).not.toContain("tables/");
    expect(result.output).not.toContain("Missing:");
  });

  it("never lists the templates", async () => {
    const root = appWithDesignEngine();
    await runCli(["copy", "templates", "buttons"], root);
    writeFileSync(join(root, "src/design-engine/styles/theme.ts"), "// my theme\n", "utf-8");

    const result = await runCli(["diff", "components"], root);

    expect(result.output).toBe("The app's copies of buttons match the master copy.\n");
  });

  it("also shows changes in a shared file the app has that none of its components use", async () => {
    const root = await appWith("buttons");
    mkdirSync(join(root, "src/components"), { recursive: true });
    writeFileSync(join(root, "src/components/utils.ts"), `// my utils\n${master("utils.ts")}`, "utf-8");

    const result = await runCli(["diff", "components"], root);

    expect(result.exitCode).toBe(0);
    expect(result.output).toContain("--- src/components/utils.ts\n+++ components/utils.ts\n");
    expect(result.output).toContain("\n-// my utils\n");
  });

  it("says when the app has no components", async () => {
    const result = await runCli(["diff", "components"], appWithDesignEngine());

    expect(result).toEqual({
      exitCode: 0,
      output: "The app has no Design Engine Components to compare. Run `pnpm exec dsngn copy <component>` to copy one, "
        + "or `pnpm exec dsngn copy components` to copy them all.\n",
      errors: "",
    });
  });

  it("writes nothing", async () => {
    const root = await appWith("links");
    editCopy(root, "links/Link.tsx", "export", "// my change\nexport");
    rmSync(join(root, "src/components/links/LINKS.md"));
    const before = componentFilesIn(root).map((file) => [file, copy(root, file)]);

    await runCli(["diff", "components"], root);

    expect(componentFilesIn(root).map((file) => [file, copy(root, file)])).toEqual(before);
  });
});

describe("mixed targets", () => {
  it("diff templates never lists components", async () => {
    const root = createApp();
    await runCli(["copy", "templates", "buttons"], root);
    editCopy(root, "buttons/Button.tsx", "export", "// my change\nexport");

    const result = await runCli(["diff", "templates"], root);

    expect(result.output).toContain("match the current templates");
    expect(result.output).not.toContain("src/components");
  });

  it("copy templates buttons copies the templates first, then the component", async () => {
    const root = createApp();

    const result = await runCli(["copy", "templates", "buttons"], root);

    expect(result.exitCode).toBe(0);
    expect(read(root, "src/design-engine/styles/theme.ts")).toBe(template("styles/theme.ts"));
    expect(copy(root, "buttons/Button.tsx")).toBe(master("buttons/Button.tsx"));
    expect(result.output.indexOf("Copied the Design Engine templates")).toBeLessThan(result.output.indexOf("Copied into src/components:"));
  });

  it("copy templates buttons with relative imports imports the folders by relative paths", async () => {
    const root = createBareApp({ "design-engine.config.ts": configText({ imports: "relative" }) });

    const result = await runCli(["copy", "templates", "buttons"], root);

    expect(result.exitCode).toBe(0);
    expect(copy(root, "buttons/Button.tsx")).toBe(
      master("buttons/Button.tsx")
        .replace("\"@/design-engine\"", "\"../../design-engine\"")
        .replace("\"@/components/types\"", "\"../types\""),
    );
  });

  it("copy buttons templates runs in that order, so buttons fails before the templates are copied", async () => {
    const root = createApp();

    const result = await runCli(["copy", "buttons", "templates"], root);

    expect(result.exitCode).toBe(1);
    expect(result.errors).toContain("dsngn: the Design Engine folder \"src/design-engine\" doesn't exist, so no components were copied.");
    expect(componentFilesIn(root)).toEqual([]);
    expect(read(root, "src/design-engine/styles/theme.ts")).toBe(template("styles/theme.ts"));
  });

  it("diff templates components shows the template diff, then the component diff", async () => {
    const root = createApp();
    await runCli(["copy", "templates", "buttons"], root);
    writeFileSync(join(root, "src/design-engine/styles/theme.ts"), "// my theme\n", "utf-8");
    editCopy(root, "buttons/Button.tsx", "export", "// my change\nexport");

    const { output } = await runCli(["diff", "templates", "components"], root);
    const reversed = await runCli(["diff", "components", "templates"], root);

    const templateAt = output.indexOf("--- src/design-engine/styles/theme.ts");
    const componentAt = output.indexOf("--- src/components/buttons/Button.tsx");
    expect(templateAt).toBeGreaterThanOrEqual(0);
    expect(componentAt).toBeGreaterThan(templateAt);
    expect(reversed.output.indexOf("--- src/components/buttons/Button.tsx"))
      .toBeLessThan(reversed.output.indexOf("--- src/design-engine/styles/theme.ts"));
  });
});

describe("imports and folders", () => {
  const filesIn = (root: string, dir: string) => readdirSync(join(root, dir), { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => relative(join(root, dir), join(entry.parentPath, entry.name)).split(sep).join("/"))
    .sort();
  const relativeUi = { "design-engine.config.ts": configText({ imports: "relative", componentsDirectory: "src/ui" }) };
  const aliasUi = { "design-engine.config.ts": configText({ componentsDirectory: "src/ui" }), "tsconfig.json": atSrc };

  it("with relative imports, copies into componentsDirectory, writes the barrel there and imports by relative paths", async () => {
    const root = createBareApp(relativeUi);

    const result = await runCli(["copy", "templates", "tables"], root);

    expect(result.exitCode).toBe(0);
    expect(existsSync(join(root, "src/components"))).toBe(false);
    expect(filesIn(root, "src/ui")).toEqual(expect.arrayContaining(["buttons/Button.tsx", "index.tsx", "tables/Table.tsx", "types.ts"]));
    const table = read(root, "src/ui/tables/Table.tsx");
    expect(table).toContain("import { css, elementStyles, theme, type StyleObject } from \"../../design-engine\";");
    expect(table).toContain("import { Button } from \"../buttons/Button\";");
    expect(read(root, "src/ui/types.ts")).toContain("export type { Width } from \"../design-engine\";");
    // The docs show how an app imports the components, so they are copied as they are.
    expect(read(root, "src/ui/tables/TABLES.md")).toBe(master("tables/TABLES.md"));
    expect(read(root, "src/ui/index.tsx")).toContain("export * from \"./tables/Table\";");
    expect(result.output).toContain("Copied into src/ui:\n");
    expect(result.output).toContain("  src/ui/tables/Table.tsx\n");
    expect(result.output).toContain("Re-exported from src/ui/index.tsx:");
  });

  it("with alias imports, imports each folder through the alias tsconfig.json resolves to it", async () => {
    const root = createBareApp(aliasUi);

    const result = await runCli(["copy", "templates", "tables"], root);

    expect(result.exitCode).toBe(0);
    const table = read(root, "src/ui/tables/Table.tsx");
    expect(table).toContain("import { Button } from \"@/ui/buttons/Button\";");
    expect(table).toContain("from \"@/design-engine\";");
    expect(table).not.toContain("@/components");
    expect(read(root, "src/ui/types.ts")).toContain("export type { Width } from \"@/design-engine\";");
  });

  it("with alias imports and no alias for a folder, says how to add one and writes nothing", async () => {
    const root = createBareApp({
      "design-engine.config.ts": configText({ componentsDirectory: "src/ui" }),
      "src/design-engine/index.ts": "export {};\n",
    });

    const result = await runCli(["copy", "buttons"], root);

    expect(result.exitCode).toBe(1);
    expect(result.output).toBe("");
    expect(result.errors).toContain(
      "dsngn: imports is \"alias\" in design-engine.config.ts, but no alias in compilerOptions.paths in tsconfig.json "
      + "resolves to designEngineDirectory \"src/design-engine\".",
    );
    expect(result.errors).toContain("\"@/*\": [\"./src/*\"]");
    expect(result.errors).toContain("resolve: { alias: { \"@\": fileURLToPath(new URL(\"./src\", import.meta.url)) } }");
    expect(result.errors).toContain("Or set imports to \"relative\" in design-engine.config.ts.");
    expect(result.errors.endsWith("Then run `pnpm exec dsngn copy buttons` again.\n")).toBe(true);
    expect(existsSync(join(root, "src/ui"))).toBe(false);
  });

  it("copies the templates with alias imports even without an alias, since they import no folder", async () => {
    const root = createBareApp({ "design-engine.config.ts": configText() });

    const result = await runCli(["copy", "templates"], root);

    expect(result.exitCode).toBe(0);
    expect(read(root, "src/design-engine/index.ts")).toBe(template("index.ts"));
  });

  it.each([
    ["no imports", { imports: undefined }, "dsngn: design-engine.config.ts has no imports. Set it to \"relative\" or \"alias\"."],
    ["an invalid imports", { imports: "absolute" }, "dsngn: imports \"absolute\" in design-engine.config.ts must be \"relative\" or \"alias\"."],
    ["no componentsDirectory", { componentsDirectory: undefined }, "dsngn: design-engine.config.ts has no componentsDirectory."],
    ["no designEngineDirectory", { designEngineDirectory: undefined }, "dsngn: design-engine.config.ts has no designEngineDirectory."],
  ])("rejects a config with %s for every target and writes nothing", async (_, fields, message) => {
    const root = createApp({ "design-engine.config.ts": configText(fields) });

    for (const args of [["copy", "templates"], ["copy", "buttons"], ["diff", "templates"], ["diff", "components"]]) {
      const result = await runCli(args, root);
      expect(result.exitCode).toBe(1);
      expect(result.output).toBe("");
      expect(result.errors).toContain(message);
      expect(result.errors).toContain(`Then run \`pnpm exec dsngn ${args.join(" ")}\` again.`);
    }
    expect(topLevel(root)).toEqual(["design-engine.config.ts", "tsconfig.json"]);
  });

  it.each([
    ["an absolute path", "/src/ui", "dsngn: componentsDirectory \"/src/ui\" must be relative to the app root"],
    ["the app root", ".", "dsngn: componentsDirectory \".\" is the app root."],
    ["a folder outside the app", "../ui", "dsngn: componentsDirectory \"../ui\" is outside the app root, so dsngn won't copy"],
    ["an import alias", "@/ui", "dsngn: componentsDirectory \"@/ui\" is an import alias, but the folders are always paths."],
  ])("rejects %s as componentsDirectory and writes nothing", async (_, value, message) => {
    const root = createApp({
      "design-engine.config.ts": configText({ componentsDirectory: value }),
      "src/design-engine/index.ts": "export {};\n",
    });

    for (const args of [["copy", "buttons"], ["copy", "components"], ["diff", "components"], ["diff", "buttons"]]) {
      const result = await runCli(args, root);
      expect(result.exitCode).toBe(1);
      expect(result.output).toBe("");
      expect(result.errors).toContain(message);
      expect(result.errors.toLowerCase()).toContain(`then run \`pnpm exec dsngn ${args.join(" ")}\` again.`);
    }
    expect(topLevel(root)).toEqual(["design-engine.config.ts", "src", "tsconfig.json"]);
    expect(filesIn(root, "src")).toEqual(["design-engine/index.ts"]);
    expect(existsSync(join(root, "../ui"))).toBe(false);
  });

  it.each([
    ["relative", relativeUi],
    ["alias", aliasUi],
  ])("diff finds no differences in untouched copies with %s imports, and shows an edit", async (_, files) => {
    const root = createBareApp(files);
    await runCli(["copy", "templates", "components"], root);

    expect((await runCli(["diff", "components"], root)).output).toContain("match the master copy");
    expect((await runCli(["diff", "tables"], root)).output).toContain("match the master copy");

    const path = join(root, "src/ui/tables/Table.tsx");
    writeFileSync(path, readFileSync(path, "utf-8").replace("export", "// my change\nexport"), "utf-8");
    const result = await runCli(["diff", "tables"], root);
    expect(result.output).toContain("--- src/ui/tables/Table.tsx\n+++ components/tables/Table.tsx");
    expect(result.output).toContain("-// my change");
    expect(result.output.match(/^[-+](?![-+])/gm)).toHaveLength(1);
  });

  // The copies must build in an app with either import style: TypeScript checks every copied file.
  it.each([
    ["relative", relativeUi],
    ["alias", aliasUi],
  ])("copies components that typecheck with %s imports", async (_, files) => {
    const root = createBareApp(files);
    for (const pkg of ["solid-js", "@solidjs/web", "@solidjs/signals", "@solidjs/diagnostics", "solid-icons"]) {
      mkdirSync(dirname(join(root, "node_modules", pkg)), { recursive: true });
      symlinkSync(join(packageDir, "node_modules", pkg), join(root, "node_modules", pkg), "dir");
    }
    expect((await runCli(["copy", "templates", "components"], root)).exitCode).toBe(0);

    const { default: ts } = await import("typescript");
    const appFiles = ["src/design-engine", "src/ui"]
      .flatMap((dir) => filesIn(root, dir).map((file) => `${dir}/${file}`))
      .filter((file) => /\.tsx?$/.test(file))
      .map((file) => join(root, file));
    const tsconfig = JSON.parse((files as Record<string, string>)["tsconfig.json"] ?? "{\"compilerOptions\":{}}") as {
      compilerOptions: { paths?: Record<string, string[]> };
    };
    const program = ts.createProgram(appFiles, {
      jsx: ts.JsxEmit.Preserve,
      jsxImportSource: "@solidjs/web",
      module: ts.ModuleKind.ESNext,
      moduleResolution: ts.ModuleResolutionKind.Bundler,
      target: ts.ScriptTarget.ESNext,
      strict: true,
      skipLibCheck: true,
      noEmit: true,
      types: [],
      paths: tsconfig.compilerOptions.paths,
      pathsBasePath: root,
    } as Parameters<typeof ts.createProgram>[1]);
    // The package's own source isn't the app's to check: only the copied files are.
    const errors = ts.getPreEmitDiagnostics(program)
      .filter((diagnostic) => diagnostic.file !== undefined && appFiles.includes(resolve(diagnostic.file.fileName)))
      .map((diagnostic) => `${relative(root, diagnostic.file!.fileName)}: ${ts.flattenDiagnosticMessageText(diagnostic.messageText, "\n")}`);
    expect(errors).toEqual([]);
  }, 60_000);
});

describe("arguments", () => {
  it.each([
    ["no arguments", []],
    ["an unknown verb", ["add"]],
    ["an unknown verb with a target", ["update", "templates"]],
    ["a missing target", ["copy"]],
    ["a missing target with --force", ["copy", "--force"]],
    ["--force on diff", ["diff", "templates", "--force"]],
    ["an unknown option", ["copy", "templates", "--forse"]],
  ])("prints usage on stderr, exits non-zero and writes nothing for %s", async (_, args) => {
    const root = createBareApp();

    const result = await runCli(args, root);

    expect(result.exitCode).toBe(1);
    expect(result.output).toBe("");
    expect(result.errors).toContain(usageLine);
    expect(topLevel(root)).toEqual([]);
  });

  it.each([
    ["a missing target", ["copy"], "dsngn: copy needs a target. Run `pnpm exec dsngn copy <target...>`"],
    ["an unknown option", ["copy", "templates", "-f"], "dsngn: unknown option \"-f\". The only option is --force."],
    ["--force on diff", ["diff", "links", "--force"], "dsngn: diff never writes, so it has no --force. Run `pnpm exec dsngn diff links`."],
  ])("says what was wrong before the usage for %s", async (_, args, message) => {
    const result = await runCli(args, createApp());

    expect(result.errors.startsWith(message)).toBe(true);
    expect(result.errors).toContain(`\n\n${usageLine}`);
  });

  it("names an unknown verb", async () => {
    const result = await runCli(["add", "buttons"], createApp());

    expect(result.exitCode).toBe(1);
    expect(result.errors.startsWith(`dsngn: unknown verb "add". The verbs are init, copy and diff.\n\n${usageLine}`)).toBe(true);
  });

  it("prints only the usage when there are no arguments", async () => {
    const result = await runCli([], createApp());

    expect(result.errors.startsWith(usageLine)).toBe(true);
  });

  it("rejects an unknown target or component before copying anything, and lists the components", async () => {
    const root = createApp();

    const result = await runCli(["copy", "templates", "carousel"], root);

    expect(result.exitCode).toBe(1);
    expect(result.output).toBe("");
    expect(result.errors).toContain("dsngn: unknown target \"carousel\"");
    expect(result.errors).toContain("buttons, checkboxes, field-wrappers, inputs, links, modals, radio-buttons, tables, theme-picker");
    expect(existsSync(join(root, "src/design-engine"))).toBe(false);
  });

  it.each([["--help"], ["-h"], ["copy", "--help"], ["diff", "templates", "-h"], ["init", "--help"]])("prints usage for %j", async (...args) => {
    const root = createBareApp();

    const result = await runCli(args, root);

    expect(result.exitCode).toBe(0);
    expect(result.output).toContain(usageLine);
    expect(result.output).toContain("--design-engine-directory <path>");
    expect(result.errors).toBe("");
    expect(topLevel(root)).toEqual([]);
  });
});

describe("init", () => {
  const flags = ["--imports", "relative", "--design-engine-directory", "src/design-engine", "--components-directory", "src/components"];
  const fullCommand = "pnpm exec dsngn init --imports relative --design-engine-directory src/design-engine "
    + "--components-directory src/components";
  const written = (imports: string, designEngineDirectory: string, componentsDirectory: string) => [
    "import { defineConfig } from \"@thega/design-engine\";",
    "",
    "export default defineConfig({",
    "  // How the copied components import the two folders: \"relative\" or \"alias\".",
    `  imports: "${imports}",`,
    "  // The folders are always paths relative to the app root, with no leading slash and no alias, such as",
    "  // \"src/design-engine\" and \"src/components\".",
    `  designEngineDirectory: "${designEngineDirectory}",`,
    `  componentsDirectory: "${componentsDirectory}",`,
    "});",
    "",
  ].join("\n");

  // A terminal that gives these answers in order, and records each question it was asked. An empty answer is Enter.
  function terminal(...answers: string[]) {
    const questions: string[] = [];
    const ask = async (question: string) => {
      questions.push(question);
      const answer = answers.shift();
      if (answer === undefined) throw new Error(`no answer left for: ${question}`);
      return answer;
    };
    return { ask, questions };
  }

  it("with every flag, writes the config without asking and prints the next step", async () => {
    const root = createBareApp();
    const { ask, questions } = terminal();

    const result = await runCli(["init", ...flags], root, ask);

    expect(result.exitCode).toBe(0);
    expect(result.errors).toBe("");
    expect(questions).toEqual([]);
    expect(read(root, "design-engine.config.ts")).toBe(written("relative", "src/design-engine", "src/components"));
    expect(result.output).toContain("Wrote design-engine.config.ts.\n");
    expect(result.output).toContain("pnpm exec dsngn copy templates");
    expect(topLevel(root)).toEqual(["design-engine.config.ts"]);
  });

  it("accepts each flag written as --flag=value", async () => {
    const root = createBareApp();

    const result = await runCli(
      ["init", "--imports=alias", "--design-engine-directory=src/look", "--components-directory=src/ui"],
      root,
    );

    expect(result.exitCode).toBe(0);
    expect(read(root, "design-engine.config.ts")).toBe(written("alias", "src/look", "src/ui"));
  });

  it("with alias imports, says the copied components need an alias in tsconfig.json and vite.config.ts", async () => {
    const root = createBareApp();

    const result = await runCli(
      ["init", "--imports", "alias", "--design-engine-directory", "src/design-engine", "--components-directory", "src/components"],
      root,
    );

    expect(result.exitCode).toBe(0);
    expect(result.output).toContain("pnpm exec dsngn copy templates");
    expect(result.output).toContain(
      "imports is \"alias\", so the copied components need an \"@\" alias for src/ in tsconfig.json and vite.config.ts",
    );
    const relative = await runCli(["init", ...flags], createBareApp());
    expect(relative.output).not.toContain("alias");
  });

  it("writes a config that copy and the Vite plugin's checks accept", async () => {
    const root = createBareApp();

    await runCli(["init", "--imports", "relative", "--design-engine-directory", "app/look", "--components-directory", "app/ui"], root);
    const result = await runCli(["copy", "templates", "buttons"], root);

    expect(result.exitCode).toBe(0);
    expect(read(root, "app/look/styles/theme.ts")).toBe(template("styles/theme.ts"));
    expect(read(root, "app/ui/buttons/Button.tsx")).toContain("from \"../../look\";");
  });

  it("normalizes the folders it writes", async () => {
    const root = createBareApp();

    await runCli(["init", "--imports", "alias", "--design-engine-directory", "./src/look/", "--components-directory", "src/x/../ui"], root);

    expect(read(root, "design-engine.config.ts")).toBe(written("alias", "src/look", "src/ui"));
  });

  it("with a Design Engine folder outside the app, says to copy the templates in the app that owns it", async () => {
    const root = createBareApp();

    const result = await runCli(
      ["init", "--imports", "relative", "--design-engine-directory", "../shared", "--components-directory", "src/components"],
      root,
    );

    expect(result.exitCode).toBe(0);
    expect(read(root, "design-engine.config.ts")).toBe(written("relative", "../shared", "src/components"));
    expect(result.output).not.toContain("to copy the templates into ../shared");
    expect(result.output).toContain(
      "Next step: ../shared is outside this app, so run `pnpm exec dsngn copy templates` in the app that owns that folder.",
    );
  });

  it("without a terminal, fails on a missing flag with the full flags command and writes nothing", async () => {
    const root = createBareApp();

    const result = await runCli(["init", "--imports", "relative"], root);

    expect(result.exitCode).toBe(1);
    expect(result.output).toBe("");
    expect(result.errors).toContain("dsngn: init needs --design-engine-directory and --components-directory");
    expect(result.errors).toContain(fullCommand);
    expect(topLevel(root)).toEqual([]);
  });

  it.each([
    ["imports that isn't relative or alias", ["--imports", "absolute"], "dsngn: imports \"absolute\" must be \"relative\" or \"alias\"."],
    ["an absolute designEngineDirectory", ["--design-engine-directory", "/src/look"], "dsngn: designEngineDirectory \"/src/look\" must be relative to the app root"],
    ["the app root as componentsDirectory", ["--components-directory", "."], "dsngn: componentsDirectory \".\" is the app root."],
    ["a componentsDirectory outside the app", ["--components-directory", "../ui"], "dsngn: componentsDirectory \"../ui\" is outside the app root"],
    ["an alias as componentsDirectory", ["--components-directory", "@/ui"], "dsngn: componentsDirectory \"@/ui\" is an import alias"],
    ["designEngineDirectory as componentsDirectory", ["--components-directory", "./src/design-engine"], "dsngn: componentsDirectory \"src/design-engine\" is also designEngineDirectory."],
  ])("rejects a flag with %s and writes nothing", async (_, flag, message) => {
    const root = createBareApp();
    const { ask } = terminal();
    const args = [...flags];
    args.splice(args.indexOf(flag[0]), 2, ...flag);

    const result = await runCli(["init", ...args], root, ask);

    expect(result.exitCode).toBe(1);
    expect(result.errors).toContain(message);
    expect(result.errors).toContain(fullCommand);
    expect(topLevel(root)).toEqual([]);
  });

  it("changes nothing when the app already has a config, and says how to change it", async () => {
    const root = createBareApp({ "design-engine.config.ts": "// mine\n" });
    const { ask, questions } = terminal();

    const result = await runCli(["init", ...flags], root, ask);

    expect(result.exitCode).toBe(1);
    expect(result.output).toBe("");
    expect(questions).toEqual([]);
    expect(result.errors).toBe(
      "dsngn: design-engine.config.ts already exists, so init changed nothing. Edit it by hand, or delete "
      + "design-engine.config.ts and run `pnpm exec dsngn init` again.\n",
    );
    expect(read(root, "design-engine.config.ts")).toBe("// mine\n");
  });

  it("in a terminal, asks the three questions and takes the default answers on Enter", async () => {
    const root = createBareApp();
    const { ask, questions } = terminal("", "", "");

    const result = await runCli(["init"], root, ask);

    expect(result.exitCode).toBe(0);
    expect(questions).toHaveLength(3);
    expect(questions[0]).toContain("relative");
    expect(questions[0]).toContain("alias");
    expect(questions[1]).toContain("designEngineDirectory");
    expect(questions[1]).toContain("(src/design-engine)");
    expect(questions[1]).toContain("a path relative to the app root, with no leading slash and no alias");
    expect(questions[2]).toContain("a path relative to the app root, with no leading slash and no alias");
    expect(questions[2]).toContain("componentsDirectory");
    expect(questions[2]).toContain("(src/components)");
    expect(read(root, "design-engine.config.ts")).toBe(written("relative", "src/design-engine", "src/components"));
    expect(result.output).toContain("pnpm exec dsngn copy templates");
  });

  it("writes the answers given", async () => {
    const root = createBareApp();
    const { ask } = terminal(" alias ", "app/look", "app/ui");

    await runCli(["init"], root, ask);

    expect(read(root, "design-engine.config.ts")).toBe(written("alias", "app/look", "app/ui"));
  });

  it("asks again after an invalid answer, with the error before the question", async () => {
    const root = createBareApp();
    const { ask, questions } = terminal("absolute", "relative", "/src/look", ".", "", "../ui", "src/ui");

    const result = await runCli(["init"], root, ask);

    expect(result.exitCode).toBe(0);
    expect(questions).toHaveLength(7);
    expect(questions[1]).toBe(`dsngn: imports "absolute" must be "relative" or "alias".\n${questions[0]}`);
    expect(questions[3].startsWith("dsngn: designEngineDirectory \"/src/look\" must be relative to the app root")).toBe(true);
    expect(questions[3].endsWith(`\n${questions[2]}`)).toBe(true);
    expect(questions[4].startsWith("dsngn: designEngineDirectory \".\" is the app root.")).toBe(true);
    expect(questions[6].startsWith("dsngn: componentsDirectory \"../ui\" is outside the app root")).toBe(true);
    expect(read(root, "design-engine.config.ts")).toBe(written("relative", "src/design-engine", "src/ui"));
  });

  it("asks again when the components folder is the Design Engine folder", async () => {
    const root = createBareApp();
    const { ask, questions } = terminal("", "src/look", "src/look", "");

    const result = await runCli(["init"], root, ask);

    expect(result.exitCode).toBe(0);
    expect(questions).toHaveLength(4);
    expect(questions[3]).toBe(
      "dsngn: componentsDirectory \"src/look\" is also designEngineDirectory. Set it to a folder of its own, such as "
      + `"src/components".\n${questions[2]}`,
    );
    expect(read(root, "design-engine.config.ts")).toBe(written("relative", "src/look", "src/components"));
  });

  it("asks again when the Design Engine folder it asks for is the components folder its flag gives", async () => {
    const root = createBareApp();
    const { ask, questions } = terminal("src/ui", "");

    const result = await runCli(["init", "--imports", "relative", "--components-directory", "src/ui"], root, ask);

    expect(result.exitCode).toBe(0);
    expect(questions).toHaveLength(2);
    expect(questions[1].startsWith(
      "dsngn: designEngineDirectory \"src/ui\" is also componentsDirectory. Set it to a folder of its own, such as "
      + "\"src/design-engine\".\n",
    )).toBe(true);
    expect(read(root, "design-engine.config.ts")).toBe(written("relative", "src/design-engine", "src/ui"));
  });

  it("asks only the questions whose flags are missing", async () => {
    const root = createBareApp();
    const { ask, questions } = terminal("src/ui");

    await runCli(["init", "--imports", "alias", "--design-engine-directory", "src/look"], root, ask);

    expect(questions).toHaveLength(1);
    expect(questions[0]).toContain("componentsDirectory");
    expect(read(root, "design-engine.config.ts")).toBe(written("alias", "src/look", "src/ui"));
  });

  it.each([
    ["an unknown option", ["--force"], "dsngn: unknown option \"--force\" for init."],
    ["a flag with no value", ["--imports"], "dsngn: --imports needs a value."],
    ["a flag followed by another flag", ["--imports", "--components-directory", "src/ui"], "dsngn: --imports needs a value."],
    ["a target", ["templates"], "dsngn: init takes no target."],
  ])("rejects %s with usage and writes nothing", async (_, args, message) => {
    const root = createBareApp();
    const { ask, questions } = terminal();

    const result = await runCli(["init", ...args], root, ask);

    expect(result.exitCode).toBe(1);
    expect(result.output).toBe("");
    expect(questions).toEqual([]);
    expect(result.errors.startsWith(message)).toBe(true);
    expect(result.errors).toContain(`\n\n${usageLine}`);
    expect(topLevel(root)).toEqual([]);
  });
});

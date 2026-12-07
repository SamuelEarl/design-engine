// @vitest-environment node
import { afterEach, describe, expect, it } from "vitest";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve, sep } from "node:path";
import { generatedCSSFile } from "./config.js";
import { runCli } from "./dsngn.js";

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
// node_modules, the way the workspace links it, so the config that `copy templates` writes can import defineConfig.
function createApp(files: Record<string, string> = {}): string {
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

const usageLine = "Usage: dsngn <copy | diff> <target...> [--force]";

describe("copy templates", () => {
  it("copies index.ts, css/ and styles/ into src/design-engine and writes the config", async () => {
    const root = createApp();

    const result = await runCli(["copy", "templates"], root);

    expect(result.exitCode).toBe(0);
    expect(templateFiles).toEqual(expect.arrayContaining(["index.ts", "css/main.css", "styles/theme.ts"]));
    for (const file of templateFiles) expect(read(root, `src/design-engine/${file}`)).toBe(template(file));
    expect(read(root, "design-engine.config.ts")).toContain("designEngineDirectory: \"src/design-engine\"");
    expect(read(root, "design-engine.config.ts")).toContain("import { defineConfig } from \"@thega/design-engine\";");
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
    expect(output).toContain("Wrote design-engine.config.ts");
    expect(output).toContain("designEnginePlugin()");
    expect(output).toContain("src/design-engine/css/main.css");
  });

  it("keeps an existing config and copies into its designEngineDirectory", async () => {
    const config = "export default { designEngineDirectory: \"app/look\" };\n";
    const root = createApp({ "design-engine.config.ts": config });

    const result = await runCli(["copy", "templates"], root);

    expect(result.exitCode).toBe(0);
    expect(read(root, "design-engine.config.ts")).toBe(config);
    expect(read(root, "app/look/styles/theme.ts")).toBe(template("styles/theme.ts"));
    expect(existsSync(join(root, "src/design-engine"))).toBe(false);
    expect(result.output).not.toContain("Wrote design-engine.config.ts");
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
    expect(result.output).not.toContain("Wrote design-engine.config.ts");
  });

  it("rejects a designEngineDirectory that is the app root", async () => {
    const root = createApp({ "design-engine.config.ts": "export default { designEngineDirectory: \".\" };\n" });

    const result = await runCli(["copy", "templates"], root);

    expect(result.exitCode).toBe(1);
    expect(result.errors).toContain("designEngineDirectory \".\" is the app root");
    expect(existsSync(join(root, "index.ts"))).toBe(false);
  });

  it("rejects a designEngineDirectory outside the app root and writes nothing outside it", async () => {
    const root = createApp({ "design-engine.config.ts": "export default { designEngineDirectory: \"../outside\" };\n" });

    const result = await runCli(["copy", "templates"], root);

    expect(result.exitCode).toBe(1);
    expect(result.errors).toContain("designEngineDirectory \"../outside\" is outside the app root");
    expect(existsSync(join(root, "../outside"))).toBe(false);
  });

  it("tells the user to install the package when the config can't import it", async () => {
    const root = createApp({
      "design-engine.config.ts": "import { defineConfig } from \"@thega/design-engine\";\nexport default defineConfig({});\n",
    });
    rmSync(join(root, "node_modules"), { recursive: true });

    const result = await runCli(["copy", "templates"], root);

    expect(result.exitCode).toBe(1);
    expect(result.errors).toContain("doesn't have it installed. Run `pnpm add @thega/design-engine`");
    expect(existsSync(join(root, "src/design-engine"))).toBe(false);
  });
});

describe("copy templates --force", () => {
  it("refreshes every template file and keeps an existing config unchanged", async () => {
    const config = "export default { designEngineDirectory: \"src/design-engine\" };\n";
    const root = createApp({
      "design-engine.config.ts": config,
      "src/design-engine/styles/theme.ts": "// my theme\n",
      "src/design-engine/index.ts": "// my barrel\n",
    });

    const result = await runCli(["copy", "templates", "--force"], root);

    expect(result.exitCode).toBe(0);
    for (const file of templateFiles) expect(read(root, `src/design-engine/${file}`)).toBe(template(file));
    expect(read(root, "design-engine.config.ts")).toBe(config);
    expect(result.output).not.toContain("Kept these files");
    expect(result.output).not.toContain("Wrote design-engine.config.ts");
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
    expect(existsSync(join(root, "design-engine.config.ts"))).toBe(false);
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

  it("exits 1 and writes nothing when the Design Engine isn't set up", async () => {
    const root = createApp();

    const result = await runCli(["copy", "links"], root);

    expect(result.exitCode).toBe(1);
    expect(componentFilesIn(root)).toEqual([]);
    expect(result.output).toBe("");
    expect(result.errors).toContain("dsngn: the Design Engine isn't set up in this app, so no components were copied.");
    expect(result.errors).toContain("Run `pnpm exec dsngn copy templates` to set it up, then run this command again.");
  });

  it("counts design-engine.config.ts on its own as the Design Engine being set up", async () => {
    const root = createApp({ "design-engine.config.ts": "export default {};\n" });

    const result = await runCli(["copy", "buttons"], root);

    expect(result.exitCode).toBe(0);
    expect(componentFilesIn(root)).toEqual([...buttonsFiles, "index.tsx", "types.ts"].sort());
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
    const root = createApp({
      "pnpm-workspace.yaml": "packages:\n  - apps/*\n",
      ...rootFiles,
      "apps/web/package.json": JSON.stringify({ dependencies: solid }),
      "apps/web/src/design-engine/index.ts": "export {};\n",
    });

    const result = await runCli(["copy", "tables"], join(root, "apps/web"));

    expect(result.exitCode).toBe(0);
    expect(result.output).toContain([
      "  solid-icons, imported by tables",
      "Run `pnpm add solid-icons` in the app to install them.",
    ].join("\n"));
  });

  it("says it couldn't check the app's invalid package.json even when the workspace root lists every package", async () => {
    const root = createApp({
      "pnpm-workspace.yaml": "packages:\n  - apps/*\n",
      "package.json": JSON.stringify({ dependencies: { ...solid, "solid-icons": "^1.1.0" } }),
      "apps/web/package.json": "{ not json",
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
    expect(result.output).toContain("  solid-icons, imported by modals, tables\nRun `pnpm add solid-icons` in the app to install them.");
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

  it.each([
    ["isn't valid JSON", "{ not json"],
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

  it("copy templates buttons sets up the Design Engine first, then copies the component", async () => {
    const root = createApp();

    const result = await runCli(["copy", "templates", "buttons"], root);

    expect(result.exitCode).toBe(0);
    expect(read(root, "src/design-engine/styles/theme.ts")).toBe(template("styles/theme.ts"));
    expect(copy(root, "buttons/Button.tsx")).toBe(master("buttons/Button.tsx"));
    expect(result.output.indexOf("Copied the Design Engine templates")).toBeLessThan(result.output.indexOf("Copied into src/components:"));
  });

  it("copy buttons templates runs in that order, so buttons fails before the templates are copied", async () => {
    const root = createApp();

    const result = await runCli(["copy", "buttons", "templates"], root);

    expect(result.exitCode).toBe(1);
    expect(result.errors).toContain("dsngn: the Design Engine isn't set up in this app, so no components were copied.");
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

describe("arguments", () => {
  it.each([
    ["no arguments", []],
    ["an unknown verb", ["init"]],
    ["an unknown verb with a target", ["update", "templates"]],
    ["a missing target", ["copy"]],
    ["a missing target with --force", ["copy", "--force"]],
    ["--force on diff", ["diff", "templates", "--force"]],
    ["an unknown option", ["copy", "templates", "--forse"]],
  ])("prints usage on stderr, exits non-zero and writes nothing for %s", async (_, args) => {
    const root = createApp();

    const result = await runCli(args, root);

    expect(result.exitCode).toBe(1);
    expect(result.output).toBe("");
    expect(result.errors).toContain(usageLine);
    expect(existsSync(join(root, "src/design-engine"))).toBe(false);
    expect(existsSync(join(root, "design-engine.config.ts"))).toBe(false);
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

  it("names an unknown verb, such as the old init", async () => {
    const result = await runCli(["init"], createApp());

    expect(result.exitCode).toBe(1);
    expect(result.errors.startsWith(`dsngn: unknown verb "init". The verbs are copy and diff.\n\n${usageLine}`)).toBe(true);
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
    expect(result.errors).toContain("buttons, checkboxes, field-wrappers, inputs, links, modals, radio-buttons, tables");
    expect(existsSync(join(root, "src/design-engine"))).toBe(false);
  });

  it.each([["--help"], ["-h"], ["copy", "--help"], ["diff", "templates", "-h"]])("prints usage for %j", async (...args) => {
    const root = createApp();

    const result = await runCli(args, root);

    expect(result.exitCode).toBe(0);
    expect(result.output).toContain(usageLine);
    expect(result.errors).toBe("");
    expect(existsSync(join(root, "src/design-engine"))).toBe(false);
  });
});

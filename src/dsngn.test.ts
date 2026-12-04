// @vitest-environment node
import { afterEach, describe, expect, it } from "vitest";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve, sep } from "node:path";
import { runCli } from "./dsngn.js";

// These tests run the CLI against temp app folders with the real file system and the real templates.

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
  .sort();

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
    expect(result.output).toContain("designEngineDirectory \".\" is the app root");
    expect(existsSync(join(root, "index.ts"))).toBe(false);
  });

  it("rejects a designEngineDirectory outside the app root and writes nothing outside it", async () => {
    const root = createApp({ "design-engine.config.ts": "export default { designEngineDirectory: \"../outside\" };\n" });

    const result = await runCli(["copy", "templates"], root);

    expect(result.exitCode).toBe(1);
    expect(result.output).toContain("designEngineDirectory \"../outside\" is outside the app root");
    expect(existsSync(join(root, "../outside"))).toBe(false);
  });

  it("tells the user to install the package when the config can't import it", async () => {
    const root = createApp({
      "design-engine.config.ts": "import { defineConfig } from \"@thega/design-engine\";\nexport default defineConfig({});\n",
    });
    rmSync(join(root, "node_modules"), { recursive: true });

    const result = await runCli(["copy", "templates"], root);

    expect(result.exitCode).toBe(1);
    expect(result.output).toContain("doesn't have it installed. Run `pnpm add @thega/design-engine`");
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
    expect(result.output).toContain("dsngn: the Design Engine folder");
    expect(result.output).toContain("dsngn copy templates");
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
  ])("prints usage, exits non-zero and writes nothing for %s", async (_, args) => {
    const root = createApp();

    const result = await runCli(args, root);

    expect(result.exitCode).toBe(1);
    expect(result.output).toContain(usageLine);
    expect(existsSync(join(root, "src/design-engine"))).toBe(false);
    expect(existsSync(join(root, "design-engine.config.ts"))).toBe(false);
  });

  it("names an unknown verb, such as the old init", async () => {
    const result = await runCli(["init"], createApp());

    expect(result.exitCode).toBe(1);
    expect(result.output.startsWith(`dsngn: unknown verb "init".\n\n${usageLine}`)).toBe(true);
  });

  it("prints only the usage when there are no arguments", async () => {
    const result = await runCli([], createApp());

    expect(result.output.startsWith(usageLine)).toBe(true);
  });

  it("rejects an unknown target before copying anything", async () => {
    const root = createApp();

    const result = await runCli(["copy", "templates", "carousel"], root);

    expect(result.exitCode).toBe(1);
    expect(result.output).toContain("dsngn: unknown target \"carousel\"");
    expect(result.output).toContain(usageLine);
    expect(existsSync(join(root, "src/design-engine"))).toBe(false);
  });

  it.each([["--help"], ["-h"], ["copy", "--help"], ["diff", "templates", "-h"]])("prints usage for %j", async (...args) => {
    const root = createApp();

    const result = await runCli(args, root);

    expect(result.exitCode).toBe(0);
    expect(result.output).toContain(usageLine);
    expect(existsSync(join(root, "src/design-engine"))).toBe(false);
  });
});

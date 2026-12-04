// @vitest-environment node
import { afterEach, describe, expect, it } from "vitest";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, sep } from "node:path";
import { runCli } from "./fanny-pack.js";

// These tests run the CLI against temp app folders with the real file system, the real master copy and the real
// registry.json.

const masterDir = join(import.meta.dirname, "../../src/components");
let appRoots: string[] = [];

afterEach(() => {
  for (const root of appRoots) rmSync(root, { recursive: true, force: true });
  appRoots = [];
});

// Writes each file under a new temp app root and returns the root.
function createApp(files: Record<string, string> = {}): string {
  const root = mkdtempSync(join(tmpdir(), "fanny-pack-"));
  appRoots.push(root);
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text, "utf-8");
  }
  return root;
}

// An app with the Design Engine set up, as `design-engine init` leaves it.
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

const master = (file: string) => readFileSync(join(masterDir, file), "utf-8");
const copy = (root: string, file: string) => readFileSync(join(root, "src/components", file), "utf-8");

const buttonsFiles = ["buttons/BUTTONS.md", "buttons/Button.styles.ts", "buttons/Button.tsx"];
const linksFiles = ["links/ButtonLink.tsx", "links/LINKS.md", "links/Link.tsx"];

describe("add", () => {
  it("copies the component, the components it depends on and its shared files into src/components", async () => {
    const root = appWithDesignEngine();

    const result = await runCli(["add", "links"], root);

    expect(result.exitCode).toBe(0);
    expect(componentFilesIn(root)).toEqual([...buttonsFiles, "index.tsx", ...linksFiles, "types.ts"].sort());
    for (const file of componentFilesIn(root).filter((file) => file !== "index.tsx")) {
      expect(copy(root, file)).toBe(master(file));
    }
  });

  it("copies the components and their docs, but not their tests", async () => {
    const root = appWithDesignEngine();

    await runCli(["add", "inputs", "tables"], root);

    expect(componentFilesIn(root)).toContain("inputs/TEXT_INPUT.md");
    expect(componentFilesIn(root)).toContain("utils.ts");
    expect(componentFilesIn(root).filter((file) => file.includes(".test."))).toEqual([]);
  });

  it("lists the files it copied, on stdout", async () => {
    const root = appWithDesignEngine();

    const { output, errors } = await runCli(["add", "links"], root);

    expect(errors).toBe("");

    expect(output).toContain("Copied into src/components:");
    for (const file of [...buttonsFiles, ...linksFiles, "types.ts"]) expect(output).toContain(`  src/components/${file}\n`);
  });

  it("keeps files the app already has, lists them and copies the rest", async () => {
    const myButton = "// my button\n";
    const root = appWithDesignEngine({ "src/components/buttons/Button.tsx": myButton, "src/components/types.ts": "// mine\n" });

    const result = await runCli(["add", "links"], root);

    expect(result.exitCode).toBe(0);
    expect(copy(root, "buttons/Button.tsx")).toBe(myButton);
    expect(copy(root, "types.ts")).toBe("// mine\n");
    expect(copy(root, "links/Link.tsx")).toBe(master("links/Link.tsx"));
    expect(copy(root, "buttons/BUTTONS.md")).toBe(master("buttons/BUTTONS.md"));
    expect(result.output).toContain("Kept these files, which the app already has:\n  src/components/buttons/Button.tsx\n  src/components/types.ts\n");
    // buttons/Button.tsx belongs to buttons, and types.ts is shared by buttons and links.
    expect(result.output).toContain("Run `fanny-pack diff buttons links` to see how they differ");
  });

  it("exits 1, writes nothing and lists the components when a name isn't in the registry", async () => {
    const root = appWithDesignEngine();

    const result = await runCli(["add", "links", "carousel"], root);

    expect(result.exitCode).toBe(1);
    expect(componentFilesIn(root)).toEqual([]);
    expect(result.output).toBe("");
    expect(result.errors).toContain("Unknown component: carousel");
    expect(result.errors).toContain("buttons, checkboxes, field-wrappers, inputs, links, modals, radio-buttons, tables");
  });

  it("exits 1, writes nothing and prints the init instructions when the Design Engine isn't set up", async () => {
    const root = createApp();

    const result = await runCli(["add", "links"], root);

    expect(result.exitCode).toBe(1);
    expect(readdirSync(root)).toEqual([]);
    expect(result.output).toBe("");
    expect(result.errors).toBe([
      "✖ design-engine is not set up in this app (no design-engine.config.ts or src/design-engine/).",
      "  Run:  pnpm dlx @thega/design-engine init",
      "  then re-run this command.",
      "",
    ].join("\n"));
  });

  it("counts design-engine.config.ts on its own as the Design Engine being set up", async () => {
    const root = createApp({ "design-engine.config.ts": "export default {};\n" });

    const result = await runCli(["add", "buttons"], root);

    expect(result.exitCode).toBe(0);
    expect(componentFilesIn(root)).toEqual([...buttonsFiles, "index.tsx", "types.ts"].sort());
  });
});

// The barrel lets pages import any component from "@/components", as the components' docs do.
describe("add and the barrel", () => {
  it("creates src/components/index.tsx with a re-export of each component file it copied", async () => {
    const root = appWithDesignEngine();

    const { output } = await runCli(["add", "links"], root);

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

    await runCli(["add", "links"], root);

    expect(copy(root, "index.tsx")).toBe(
      `${barrel}\nexport * from "./links/ButtonLink";\nexport * from "./links/Link";\n`,
    );
  });

  it("re-exports only the components in the command and the components they depend on", async () => {
    const root = await appWith("modals");
    writeFileSync(join(root, "src/components/index.tsx"), "", "utf-8");

    await runCli(["add", "links"], root);

    expect(copy(root, "index.tsx")).toBe(
      "export * from \"./buttons/Button\";\nexport * from \"./links/ButtonLink\";\nexport * from \"./links/Link\";\n",
    );
  });

  it("uses the app's index.ts when it has one", async () => {
    const root = appWithDesignEngine({ "src/components/index.ts": "" });

    await runCli(["add", "modals"], root);

    expect(copy(root, "index.ts")).toBe("export * from \"./modals/Modal\";\n");
    expect(existsSync(join(root, "src/components/index.tsx"))).toBe(false);
  });

  it("changes nothing and says nothing about the barrel when it already re-exports everything", async () => {
    const root = await appWith("buttons");
    const before = copy(root, "index.tsx");

    const { output } = await runCli(["add", "buttons"], root);

    expect(copy(root, "index.tsx")).toBe(before);
    expect(output).not.toContain("Re-exported");
  });
});

// An app with the named components copied in, as `add` leaves it.
async function appWith(...names: string[]): Promise<string> {
  const root = appWithDesignEngine();
  await runCli(["add", ...names], root);
  return root;
}

// Replaces the first occurrence of a line in one of the app's copies.
function editCopy(root: string, file: string, from: string, to: string) {
  const text = copy(root, file);
  expect(text).toContain(from);
  writeFileSync(join(root, "src/components", file), text.replace(from, to), "utf-8");
}

describe("diff", () => {
  it("shows a change made to a copy as a unified diff against the master copy", async () => {
    const root = await appWith("buttons");
    const line = master("buttons/Button.tsx").split("\n").find((text) => text.includes("export function Button"))!;
    editCopy(root, "buttons/Button.tsx", line, "// my change");

    const result = await runCli(["diff", "buttons"], root);

    expect(result.exitCode).toBe(0);
    expect(result.output).toContain("--- src/components/buttons/Button.tsx\n+++ master/buttons/Button.tsx\n@@ ");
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

    expect(output).toContain("--- src/components/types.ts\n+++ master/types.ts\n");
    expect(output).not.toContain("buttons/Button.tsx");
  });

  it("lists master files the app's copy is missing", async () => {
    const root = await appWith("buttons");
    rmSync(join(root, "src/components/buttons/BUTTONS.md"));

    const { output } = await runCli(["diff", "buttons"], root);

    expect(output).toContain("Missing: src/components/buttons/BUTTONS.md\n");
  });

  it("says on stderr when the app doesn't have the component, and exits 1", async () => {
    const root = await appWith("buttons");

    const result = await runCli(["diff", "modals"], root);

    expect(result).toEqual({
      exitCode: 1,
      output: "",
      errors: "The app doesn't have modals. Run `fanny-pack add modals` to copy it.\n",
    });
  });

  it("still shows the other components' changes on stdout when one named component is missing, and exits 1", async () => {
    const root = await appWith("buttons");
    editCopy(root, "buttons/Button.tsx", "export", "// my change\nexport");

    const result = await runCli(["diff", "buttons", "modals"], root);

    expect(result.exitCode).toBe(1);
    expect(result.output).toContain("\n-// my change\n");
    expect(result.output).not.toContain("modals");
    expect(result.errors).toBe("The app doesn't have modals. Run `fanny-pack add modals` to copy it.\n");
  });

  it("writes nothing", async () => {
    const root = await appWith("links");
    editCopy(root, "links/Link.tsx", "export", "// my change\nexport");
    rmSync(join(root, "src/components/links/LINKS.md"));
    const before = componentFilesIn(root).map((file) => [file, copy(root, file)]);

    await runCli(["diff", "--all"], root);

    expect(componentFilesIn(root).map((file) => [file, copy(root, file)])).toEqual(before);
  });

  it("--all shows changes in every component the app has, and skips components it doesn't have", async () => {
    const root = await appWith("links", "modals");
    editCopy(root, "links/Link.tsx", "export", "// link change\nexport");
    editCopy(root, "modals/Modal.tsx", "export", "// modal change\nexport");

    const result = await runCli(["diff", "--all"], root);

    expect(result.exitCode).toBe(0);
    expect(result.output).toContain("--- src/components/links/Link.tsx\n");
    expect(result.output).toContain("\n-// link change\n");
    expect(result.output).toContain("--- src/components/modals/Modal.tsx\n");
    expect(result.output).toContain("\n-// modal change\n");
    expect(result.output).not.toContain("tables/");
    expect(result.output).not.toContain("Missing:");
  });

  it("--all says when every copy matches", async () => {
    const root = await appWith("tables");

    const result = await runCli(["diff", "--all"], root);

    expect(result).toEqual({
      exitCode: 0,
      output: "The app's copies of buttons, checkboxes, tables match the master copy.\n",
      errors: "",
    });
  });

  it("--all says when the app has no Fanny Pack components", async () => {
    const result = await runCli(["diff", "--all"], appWithDesignEngine());

    expect(result).toEqual({
      exitCode: 0,
      output: "The app has no Fanny Pack components. Run `fanny-pack add <component>` to copy one.\n",
      errors: "",
    });
  });
});

describe("usage", () => {
  it.each([
    ["no command", []],
    ["an unknown command", ["remove", "buttons"]],
    ["add without a component", ["add"]],
    ["diff without a component or --all", ["diff"]],
    ["diff with a component and --all", ["diff", "buttons", "--all"]],
    ["an unknown option", ["add", "buttons", "--force"]],
  ])("prints the usage on stderr and exits 1 for %s", async (_, args) => {
    const root = appWithDesignEngine();

    const result = await runCli(args, root);

    expect(result.exitCode).toBe(1);
    expect(result.output).toBe("");
    expect(result.errors).toContain("Usage: fanny-pack");
    expect(componentFilesIn(root)).toEqual([]);
  });

  it("prints the usage on stdout and exits 0 for --help", async () => {
    const result = await runCli(["--help"], createApp());

    expect(result).toEqual({ exitCode: 0, output: expect.stringContaining("Usage: fanny-pack"), errors: "" });
  });
});

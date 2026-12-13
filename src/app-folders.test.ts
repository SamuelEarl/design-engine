// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import ts from "typescript";
import { aliasFor, checkConfig, checkFolder, folderImports, resolveAliasFolder, rewriteImports } from "./app-folders.ts";
import type { AppConfig, FolderImports, RootPath } from "./app-folders.ts";

let appRoots: string[] = [];

afterEach(() => {
  vi.restoreAllMocks();
  for (const root of appRoots) rmSync(root, { recursive: true, force: true });
  appRoots = [];
});

// Writes each file under a new temp app root and returns the root.
function createApp(files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), "design-engine-folders-"));
  appRoots.push(root);
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text, "utf-8");
  }
  return root;
}

const tsconfig = (paths: Record<string, string[]>, extra: Record<string, unknown> = {}) =>
  JSON.stringify({ compilerOptions: { ...extra, paths } }, null, 2);

const atSrc = { "tsconfig.json": tsconfig({ "@/*": ["./src/*"] }) };

describe("resolveAliasFolder", () => {
  it("resolves an alias through a \"*\" pattern in compilerOptions.paths", () => {
    const root = createApp(atSrc);

    expect(resolveAliasFolder(root, "@/ui")).toBe("src/ui");
    expect(resolveAliasFolder(root, "@/design-engine")).toBe("src/design-engine");
  });

  it("prefers the longest matching pattern, as TypeScript does", () => {
    const root = createApp({
      "tsconfig.json": tsconfig({ "@/*": ["./src/*"], "@/components/*": ["./lib/components/*"] }),
    });

    expect(resolveAliasFolder(root, "@/components")).toBe("lib/components");
  });

  it("resolves an exact key that maps to a folder's index.ts, as the playground's @/design-engine does", () => {
    const root = createApp({
      "tsconfig.json": tsconfig({ "@/design-engine": ["../templates/index.ts"] }),
    });

    expect(resolveAliasFolder(root, "@/design-engine")).toBe("../templates");
  });

  it("prefers an exact key over a pattern, as TypeScript does when it resolves the import", () => {
    const root = createApp({
      "tsconfig.json": tsconfig({ "@/*": ["./src/*"], "@/design-engine": ["./lib/engine/index.ts"] }),
    });

    expect(resolveAliasFolder(root, "@/design-engine")).toBe("lib/engine");
    expect(resolveAliasFolder(root, "@/components")).toBe("src/components");
  });

  it("resolves the paths against baseUrl when the tsconfig sets one", () => {
    const root = createApp({ "tsconfig.json": tsconfig({ "@/*": ["*"] }, { baseUrl: "./src" }) });

    expect(resolveAliasFolder(root, "@/ui")).toBe("src/ui");
  });

  it("reads a tsconfig.json with comments, and paths it inherits through extends", () => {
    const root = createApp({
      "tsconfig.json": "{\n  // The app's settings.\n  \"extends\": \"./config/tsconfig.base.json\",\n}\n",
      "config/tsconfig.base.json": tsconfig({ "@/*": ["../src/*"] }),
    });

    expect(resolveAliasFolder(root, "@/ui")).toBe("src/ui");
  });

  // Vite's app template keeps compilerOptions in tsconfig.app.json, which tsconfig.json references.
  it("reads the paths from a project that tsconfig.json references when it has none of its own", () => {
    const root = createApp({
      "tsconfig.json": JSON.stringify({ files: [], references: [{ path: "./tsconfig.app.json" }] }),
      "tsconfig.app.json": tsconfig({ "@/*": ["./src/*"] }),
    });

    expect(resolveAliasFolder(root, "@/ui")).toBe("src/ui");
  });

  it("returns undefined when no paths entry matches the alias, or the app has no tsconfig.json", () => {
    expect(resolveAliasFolder(createApp(atSrc), "@ui")).toBeUndefined();
    expect(resolveAliasFolder(createApp({}), "@/ui")).toBeUndefined();
  });
});

describe("aliasFor", () => {
  it("returns the alias that resolves to the folder, preferring the one given", () => {
    const root = createApp(atSrc);

    expect(aliasFor(root, "src/design-engine" as RootPath, "@/design-engine")).toBe("@/design-engine");
    expect(aliasFor(root, "src/ui" as RootPath, "@/components")).toBe("@/ui");
  });

  it("finds an exact key whose target is the folder's index.ts", () => {
    const root = createApp({
      "tsconfig.json": tsconfig({ "@thega/design-engine": ["./x.ts"], "@/design-engine": ["./src/engine/index.ts"] }),
    });

    expect(aliasFor(root, "src/engine" as RootPath, "@/design-engine")).toBe("@/design-engine");
  });

  it("returns undefined when no alias that starts with \"@\" covers the folder", () => {
    expect(aliasFor(createApp(atSrc), "app/ui" as RootPath, "@/components")).toBeUndefined();
    expect(aliasFor(createApp({}), "src/ui" as RootPath, "@/components")).toBeUndefined();
    expect(aliasFor(createApp({ "tsconfig.json": tsconfig({ "~/*": ["./src/*"] }) }), "src/ui" as RootPath, "@/components"))
      .toBeUndefined();
  });

  it("reads tsconfig.json once, and never lists the app's source files", () => {
    const root = createApp({
      "tsconfig.json": JSON.stringify({ compilerOptions: { paths: { "@/*": ["./src/*"] } }, include: ["src"] }),
      "src/ui/buttons/Button.tsx": "export {};\n",
    });
    const readDirectory = vi.spyOn(ts.sys, "readDirectory");
    const readFile = vi.spyOn(ts.sys, "readFile");

    expect(aliasFor(root, "src/ui" as RootPath, "@/components", true)).toBe("@/ui");
    expect(readDirectory).not.toHaveBeenCalled();
    expect(readFile.mock.calls.filter(([file]) => basename(file) === "tsconfig.json")).toHaveLength(1);
  });
});

describe("checkFolder", () => {
  it("returns the folder relative to the app root", () => {
    const root = createApp({});

    expect(checkFolder(root, "componentsDirectory", "./src/ui/", "dsngn")).toBe("src/ui");
    expect(checkFolder(root, "designEngineDirectory", "../shared", "dsngn")).toBe("../shared");
  });

  describe("fails with a clear error", () => {
    it("for a missing field", () => {
      expect(() => checkFolder(createApp({}), "componentsDirectory", undefined, "dsngn")).toThrow(
        "dsngn: design-engine.config.ts has no componentsDirectory. Set it to the folder relative to the app root, "
        + "such as \"src/components\".",
      );
    });

    it("for a value that isn't a folder name", () => {
      expect(() => checkFolder(createApp({}), "designEngineDirectory", 3, "design-engine")).toThrow(
        "design-engine: designEngineDirectory in design-engine.config.ts must be a folder relative to the app root, "
        + "such as \"src/design-engine\".",
      );
      expect(() => checkFolder(createApp({}), "designEngineDirectory", " ", "design-engine")).toThrow(
        "design-engine: designEngineDirectory in design-engine.config.ts must be a folder relative to the app root",
      );
    });

    it("for an absolute path", () => {
      const root = createApp({});

      expect(() => checkFolder(root, "componentsDirectory", "/src/ui", "dsngn")).toThrow(
        "dsngn: componentsDirectory \"/src/ui\" must be relative to the app root, with no leading slash, such as "
        + "\"src/components\".",
      );
    });

    it("for an import alias, since the folders are always paths", () => {
      const root = createApp({});

      expect(() => checkFolder(root, "componentsDirectory", "@/ui", "dsngn")).toThrow(
        "dsngn: componentsDirectory \"@/ui\" is an import alias, but the folders are always paths. Write it as a path "
        + "relative to the app root, with no leading slash, such as \"src/components\". To have the copied components "
        + "import the folders through aliases, set imports to \"alias\".",
      );
      expect(() => checkFolder(root, "designEngineDirectory", "@design-engine", "design-engine")).toThrow(
        "design-engine: designEngineDirectory \"@design-engine\" is an import alias",
      );
    });

    it("for the app root", () => {
      const root = createApp({});

      expect(() => checkFolder(root, "designEngineDirectory", ".", "design-engine")).toThrow(
        "design-engine: designEngineDirectory \".\" is the app root. Set it to a folder inside the app, such as "
        + "\"src/design-engine\".",
      );
      expect(() => checkFolder(root, "componentsDirectory", "src/..", "dsngn")).toThrow(
        "dsngn: componentsDirectory \"src/..\" is the app root.",
      );
    });
  });
});

describe("checkConfig", () => {
  const valid = { imports: "relative", designEngineDirectory: "src/design-engine", componentsDirectory: "src/ui" };

  it("returns the import style and the folders relative to the app root", () => {
    expect(checkConfig(createApp({}), { ...valid, designEngineDirectory: "./src/look/" }, "dsngn")).toEqual({
      imports: "relative",
      designEngineDirectory: "src/look",
      componentsDirectory: "src/ui",
    });
    expect(checkConfig(createApp({}), { ...valid, imports: "alias" }, "dsngn").imports).toBe("alias");
  });

  it("fails for a missing or unknown import style", () => {
    const root = createApp({});
    const { imports: _, ...noImports } = valid;

    expect(() => checkConfig(root, noImports, "dsngn")).toThrow(
      "dsngn: design-engine.config.ts has no imports. Set it to \"relative\" or \"alias\".",
    );
    expect(() => checkConfig(root, { ...valid, imports: "absolute" }, "design-engine")).toThrow(
      "design-engine: imports \"absolute\" in design-engine.config.ts must be \"relative\" or \"alias\".",
    );
  });

  it("fails for a config that isn't an object, such as a file with no default export", () => {
    expect(() => checkConfig(createApp({}), undefined, "dsngn")).toThrow(
      "dsngn: design-engine.config.ts has no config. Export it as the default: "
      + "`export default defineConfig({ imports, designEngineDirectory, componentsDirectory })`.",
    );
  });

  it("checks both folders", () => {
    const root = createApp({});

    expect(() => checkConfig(root, { ...valid, componentsDirectory: "/ui" }, "dsngn")).toThrow("componentsDirectory \"/ui\"");
    expect(() => checkConfig(root, { ...valid, designEngineDirectory: undefined }, "dsngn"))
      .toThrow("has no designEngineDirectory");
  });

  it("fails when both folders are the same folder, however each is written", () => {
    expect(() => checkConfig(createApp({}), { ...valid, componentsDirectory: "./src/design-engine/" }, "design-engine"))
      .toThrow(
        "design-engine: componentsDirectory \"src/design-engine\" is also designEngineDirectory. Set it to a folder "
        + "of its own, such as \"src/components\".",
      );
  });
});

describe("folderImports", () => {
  const config = (imports: "alias" | "relative", componentsDirectory = "src/ui"): AppConfig => ({
    imports,
    designEngineDirectory: "src/design-engine" as RootPath,
    componentsDirectory: componentsDirectory as RootPath,
  });

  it("gives each folder no alias for relative imports, so the copies import it by relative paths", () => {
    expect(folderImports(createApp({}), config("relative"), "dsngn")).toEqual({
      designEngineDirectory: { dir: "src/design-engine" },
      componentsDirectory: { dir: "src/ui" },
    });
  });

  it("gives each folder the alias that tsconfig.json resolves to it for alias imports", () => {
    expect(folderImports(createApp(atSrc), config("alias"), "dsngn")).toEqual({
      designEngineDirectory: { dir: "src/design-engine", alias: "@/design-engine" },
      componentsDirectory: { dir: "src/ui", alias: "@/ui" },
    });
  });

  it("fails when no alias resolves to a folder, and explains how to add one", () => {
    const root = createApp({ "tsconfig.json": tsconfig({ "@/design-engine": ["./src/design-engine/index.ts"] }) });

    expect(() => folderImports(root, config("alias"), "dsngn")).toThrow([
      "dsngn: imports is \"alias\" in design-engine.config.ts, but no alias in compilerOptions.paths in tsconfig.json "
      + "resolves to componentsDirectory \"src/ui\". Add an \"@\" alias for src/ to tsconfig.json and vite.config.ts:",
      "  tsconfig.json:   \"compilerOptions\": { \"paths\": { \"@/*\": [\"./src/*\"] } }",
      "  vite.config.ts:  resolve: { alias: { \"@\": fileURLToPath(new URL(\"./src\", import.meta.url)) } }",
      "Or set imports to \"relative\" in design-engine.config.ts.",
    ].join("\n"));
  });
});

describe("folderImports with an exact key for componentsDirectory", () => {
  it("fails when the components folder's only alias is an exact key, which can't resolve the files under it", () => {
    const root = createApp({
      "tsconfig.json": tsconfig({
        "@/design-engine": ["./src/design-engine/index.ts"],
        "@/ui": ["./src/ui/index.tsx"],
      }),
      "src/ui/index.tsx": "",
    });
    const config: AppConfig = {
      imports: "alias",
      designEngineDirectory: "src/design-engine" as RootPath,
      componentsDirectory: "src/ui" as RootPath,
    };

    expect(() => folderImports(root, config, "dsngn")).toThrow(
      "dsngn: imports is \"alias\" in design-engine.config.ts, but no alias in compilerOptions.paths in tsconfig.json "
      + "resolves to componentsDirectory \"src/ui\".",
    );
  });
});

describe("rewriteImports", () => {
  const source = [
    "import { css } from \"@/design-engine\";",
    "import type { Width } from \"@/components/types\";",
    "import { Button } from '@/components/buttons/Button';",
    "export type { Width } from \"@/design-engine\";",
    "const lazy = import(\"@/components/utils\");",
    "import { orders } from \"@/data/orders\";",
    "import { other } from \"@/components-extra/x\";",
    "",
  ].join("\n");

  it("uses each folder's alias for alias imports", () => {
    const imports: FolderImports = {
      designEngineDirectory: { dir: "src/engine" as RootPath, alias: "@/engine" },
      componentsDirectory: { dir: "src/ui" as RootPath, alias: "@ui/" },
    };

    expect(rewriteImports(source, "src/ui/tables/Table.tsx" as RootPath, imports)).toBe([
      "import { css } from \"@/engine\";",
      "import type { Width } from \"@ui/types\";",
      "import { Button } from '@ui/buttons/Button';",
      "export type { Width } from \"@/engine\";",
      "const lazy = import(\"@ui/utils\");",
      "import { orders } from \"@/data/orders\";",
      "import { other } from \"@/components-extra/x\";",
      "",
    ].join("\n"));
  });

  it("uses paths relative to the copied file for relative imports", () => {
    const imports: FolderImports = {
      designEngineDirectory: { dir: "src/design-engine" as RootPath },
      componentsDirectory: { dir: "src/ui" as RootPath },
    };

    expect(rewriteImports(source, "src/ui/tables/Table.tsx" as RootPath, imports)).toBe([
      "import { css } from \"../../design-engine\";",
      "import type { Width } from \"../types\";",
      "import { Button } from '../buttons/Button';",
      "export type { Width } from \"../../design-engine\";",
      "const lazy = import(\"../utils\");",
      "import { orders } from \"@/data/orders\";",
      "import { other } from \"@/components-extra/x\";",
      "",
    ].join("\n"));
    // A shared file sits in the components folder itself.
    expect(rewriteImports("import { a } from \"@/components/utils\";\n", "src/ui/types.ts" as RootPath, imports))
      .toBe("import { a } from \"./utils\";\n");
    // The components folder itself, from a component one folder down, is its parent folder.
    expect(rewriteImports("import { Button } from \"@/components\";\n", "src/ui/tables/Table.tsx" as RootPath, imports))
      .toBe("import { Button } from \"..\";\n");
  });
});

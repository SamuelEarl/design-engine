// Checks the package the way an app installs it from npm. It packs the package, checks that the tarball holds the
// build output, the templates, the master components and registry.json but no generated.css or test files, installs
// the tarball into a temporary app outside the workspace, runs the app's tsc, a client build and an SSR build there,
// and runs `dsngn init`, `copy templates`, `copy buttons`, `diff templates`, `diff buttons` and `diff components` from the
// installed bin. In the workspace the package is linked, so Vite treats it as source, and the unit tests can't catch a
// bug that only shows when the package sits in node_modules, such as Node loading css.js and failing on its
// virtual:design-engine import, or an app's tsc not finding the virtual:design-engine types.
//
// Run it with `pnpm test:pack`. It needs the pnpm store or registry access to install vite and typescript.
// It keeps the temporary app when a check fails, so you can look at it.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve, sep } from "node:path";
import { stripVTControlCharacters } from "node:util";

const packageDir = resolve(import.meta.dirname, "..");
const require = createRequire(join(packageDir, "package.json"));

// The app installs the same vite and typescript the package is tested with, and the workspace's pnpm.
const viteVersion = require("vite/package.json").version;
const vitestVersion = require("vitest/package.json").version;
const typescriptVersion = require("typescript/package.json").version;
const { packageManager } = JSON.parse(readFileSync(join(packageDir, "package.json"), "utf-8"));

// A small app with its own theme, base, and css() calls, a client entry, and an SSR entry.
const appFiles = {
  "design-engine.config.ts": [
    "import { defineConfig } from \"@thega/design-engine\";",
    "",
    "export default defineConfig({",
    "  imports: \"relative\",",
    "  designEngineDirectory: \"src/design-engine\",",
    "  componentsDirectory: \"src/components\",",
    "});",
    "",
  ],
  "vite.config.ts": [
    "import { defineConfig } from \"vite\";",
    "import { designEnginePlugin } from \"@thega/design-engine/vite\";",
    "",
    "export default defineConfig({ plugins: [designEnginePlugin()] });",
    "",
  ],
  "index.html": [
    "<!doctype html>",
    "<html><body><script type=\"module\" src=\"/src/main.ts\"></script></body></html>",
    "",
  ],
  "src/design-engine/index.ts": [
    "import { createCSS } from \"@thega/design-engine\";",
    "import { theme } from \"./styles/theme\";",
    "",
    "export const css = createCSS(theme);",
    "export { theme } from \"./styles/theme\";",
    "",
  ],
  "src/design-engine/styles/theme.ts": [
    "import { colorVariables } from \"@thega/design-engine\";",
    "",
    "const light = { ink: \"#123456\" };",
    "export const colorModes = { light, dark: light };",
    "export const theme = {",
    "  colors: colorVariables(light),",
    "  sizes: { 3: \"13px\" },",
    "  atRuleAliases: {",
    "    \"@md\": \"@media (width >= 768px)\",",
    "    \"@reducedMotion\": \"@media (prefers-reduced-motion: reduce)\",",
    "  },",
    "  keyframes: {},",
    "};",
    "",
  ],
  "src/design-engine/styles/base.ts": [
    "export const base = { body: { margin: \"0\" } };",
    "",
  ],
  "src/main.ts": [
    "import \"./design-engine/css/generated.css\";",
    "import { css, theme } from \"./design-engine\";",
    "",
    "document.body.className = css({",
    "  color: theme.colors.ink,",
    "  \"&:hover\": { \"&::after\": { content: \"''\" } },",
    "  \"@md\": { \"@reducedMotion\": { transition: \"none\" } },",
    "});",
    "",
  ],
  // The app's tsc reads the package the way an app's typecheck does. An app's tests import virtual:design-engine, so
  // its types must reach an app that only imports the package.
  "tsconfig.json": [
    "{",
    "  \"compilerOptions\": {",
    "    \"target\": \"ESNext\",",
    "    \"module\": \"ESNext\",",
    "    \"moduleResolution\": \"bundler\",",
    "    \"isolatedModules\": true,",
    "    \"noEmit\": true,",
    "    \"strict\": true,",
    "    \"skipLibCheck\": true,",
    "    \"types\": [\"vite/client\"]",
    "  },",
    "  \"include\": [\"src\"]",
    "}",
    "",
  ],
  // The same check with Node's own module resolution (nodenext), which needs file extensions in the package's type
  // imports. It checks only the file below, since the rest of the app is written for bundler resolution.
  "tsconfig.nodenext.json": [
    "{",
    "  \"extends\": \"./tsconfig.json\",",
    "  \"compilerOptions\": { \"module\": \"NodeNext\", \"moduleResolution\": \"NodeNext\" },",
    "  \"include\": [],",
    "  \"files\": [\"src/virtual-module-types.ts\"]",
    "}",
    "",
  ],
  // Importing the package loads its types, and with them the virtual:design-engine module. The @ts-expect-error fails
  // tsc if shorthands ever turns into any, which happens when a type import in the package doesn't resolve.
  "src/virtual-module-types.ts": [
    "import type {} from \"@thega/design-engine\";",
    "import { classNames, shorthands } from \"virtual:design-engine\";",
    "",
    "export const classCount: number = classNames.length;",
    "export const shorthandTable = shorthands;",
    "// @ts-expect-error shorthands is a ShorthandTable, so it isn't a number.",
    "export const notANumber: number = shorthands;",
    "",
  ],
  "src/entry-server.ts": [
    "import { css, theme } from \"./design-engine\";",
    "",
    "export const render = () => `<div class=\"${css({ padding: theme.sizes[3] })}\"></div>`;",
    "",
  ],
};

function run(command, args, cwd) {
  return execFileSync(command, args, { cwd, encoding: "utf-8", stdio: ["ignore", "pipe", "pipe"] });
}

function check(condition, message) {
  if (!condition) throw new Error(`test:pack: ${message}`);
  console.log(`  ✓ ${message}`);
}

// pnpm pack always leaves these out, whatever `files` says, so a stray one in the working tree is not a missing file.
// Other dotfiles, such as .editorconfig, are packed, so they are checked like any other file.
const isAlwaysIgnored = (name) =>
  [".DS_Store", ".npmrc", ".lock-wscript", "npm-debug.log", "config.gypi", "package-lock.json"].includes(name)
  || name.startsWith("._")
  || name.startsWith(".wafpickle-")
  || (name.startsWith(".") && name.endsWith(".swp"))
  || name.endsWith(".orig");

// Every file under dir that pnpm pack can include, relative to the package, with "/" separators.
function filesUnder(dir) {
  return readdirSync(join(packageDir, dir), { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && !isAlwaysIgnored(entry.name))
    .map((entry) => relative(packageDir, join(entry.parentPath, entry.name)).split(sep).join("/"));
}

const isGeneratedCSS = (path) => path.endsWith("/generated.css");
// Component tests (Button.test.tsx, utils.test.ts), type tests (types.test-d.ts) and anything else the `files` globs
// `*.test.*` and `*.test-d.*` leave out, such as a snapshot (Button.test.tsx.snap).
const isTestFile = (path) => /\.test(-d)?\./.test(path.slice(path.lastIndexOf("/") + 1));

// The barrel the playground imports the components from. `dsngn copy` writes each app its own.
const componentsBarrel = "components/index.tsx";

const tempDir = mkdtempSync(join(tmpdir(), "design-engine-pack-"));
const appDir = join(tempDir, "app");
// A playground run leaves a generated.css in the templates. When there is none, test:pack writes one before packing,
// so the check that the tarball leaves it out can fail, and removes it afterwards.
const templatesGeneratedCSS = join(packageDir, "templates/css/generated.css");
const plantedGeneratedCSS = !existsSync(templatesGeneratedCSS);
let passed = false;

try {
  if (plantedGeneratedCSS) writeFileSync(templatesGeneratedCSS, "/* Written by test:pack. */\n", "utf-8");

  console.log("Packing @thega/design-engine...");
  run("pnpm", ["pack", "--pack-destination", tempDir], packageDir);
  const tarball = readdirSync(tempDir).find((name) => name.endsWith(".tgz"));
  check(tarball !== undefined, "pnpm pack wrote a tarball");

  // The tarball's entries, relative to the package (pnpm pack puts them under package/).
  const packed = run("tar", ["-tzf", tarball], tempDir)
    .split("\n")
    .filter((line) => line !== "" && !line.endsWith("/"))
    .map((line) => line.replace(/^package\//, ""));
  // Fails naming the paths that are missing, or that shouldn't be there.
  const checkHas = (paths, message) => {
    const missing = paths.filter((path) => !packed.includes(path));
    check(missing.length === 0, missing.length === 0 ? message : `${message} (missing: ${missing.join(", ")})`);
  };
  const checkHasNo = (isUnwanted, message) => {
    const unwanted = packed.filter(isUnwanted);
    check(unwanted.length === 0, unwanted.length === 0 ? message : `${message} (found: ${unwanted.join(", ")})`);
  };
  checkHas(
    // dist/css.d.ts references virtual-module.d.ts, which holds the virtual:design-engine types.
    [
      "dist/index.js",
      "dist/index.d.ts",
      "dist/vite-plugin.js",
      "dist/vite-plugin.d.ts",
      "dist/cli.js",
      "dist/virtual-module.d.ts",
    ],
    "the tarball has the build output",
  );
  checkHas(filesUnder("templates").filter((path) => !isGeneratedCSS(path)), "the tarball has every template");
  checkHas(
    filesUnder("components").filter((path) => !isTestFile(path) && path !== componentsBarrel),
    "the tarball has every master component file",
  );
  checkHas(["registry.json"], "the tarball has registry.json");
  // CHANGELOG.md holds the snippets an app pastes into its copy of the templates when they change.
  checkHas(["LICENSE", "CHANGELOG.md"], "the tarball has the LICENSE and the CHANGELOG");
  checkHasNo(isGeneratedCSS, "the tarball has no generated.css");
  checkHasNo(isTestFile, "the tarball has no test files");
  // virtual-module.ts only declares types, so the virtual-module.js tsc writes for it holds no code.
  checkHasNo((path) => path === "dist/virtual-module.js", "the tarball has no dist/virtual-module.js");

  // pnpm pack applies publishConfig, so the packed package.json points at the build output.
  const packedManifest = JSON.parse(run("tar", ["-xzOf", tarball, "package/package.json"], tempDir));
  // Types pointing at src/ would break an app's types. The app's tsc below would fail too; this check names the cause.
  check(
    JSON.stringify(packedManifest.exports) === JSON.stringify({
      ".": { types: "./dist/index.d.ts", import: "./dist/index.js" },
      "./vite": { types: "./dist/vite-plugin.d.ts", import: "./dist/vite-plugin.js" },
    }),
    "the packed exports point their types and imports at the build output",
  );
  check(
    JSON.stringify(packedManifest.bin) === JSON.stringify({ dsngn: "./dist/cli.js" }),
    "the packed bin is dsngn, pointing at the built CLI",
  );
  check(!("private" in packedManifest), "the packed package.json isn't private");

  for (const [path, lines] of Object.entries(appFiles)) {
    mkdirSync(dirname(join(appDir, path)), { recursive: true });
    writeFileSync(join(appDir, path), lines.join("\n"), "utf-8");
  }
  writeFileSync(join(appDir, "package.json"), JSON.stringify({
    name: "design-engine-pack-app",
    private: true,
    type: "module",
    packageManager,
    dependencies: { "@thega/design-engine": `file:../${tarball}` },
    devDependencies: { typescript: typescriptVersion, vite: viteVersion },
  }, null, 2));

  console.log("Installing the tarball into a temporary app...");
  run("pnpm", ["install", "--prefer-offline"], appDir);

  console.log("Type check:");
  const installedCSSTypes = readFileSync(join(appDir, "node_modules/@thega/design-engine/dist/css.d.ts"), "utf-8");
  check(
    /^\/\/\/ <reference path="(\.\/)?virtual-module\.d\.ts"/m.test(installedCSSTypes),
    "dist/css.d.ts references virtual-module.d.ts",
  );
  for (const [config, resolution] of [["tsconfig.json", "bundler"], ["tsconfig.nodenext.json", "nodenext"]]) {
    try {
      run("pnpm", ["exec", "tsc", "-p", config], appDir);
    }
    catch (error) {
      // tsc prints its errors to stdout, and the handler at the bottom prints only stderr when there is any, so this
      // step adds both to the message.
      throw new Error(`test:pack: the app's tsc (${resolution} resolution) fails against the packed types:\n${error.stdout}${error.stderr}`);
    }
    console.log(`  ✓ the app's tsc passes with ${resolution} resolution, with the virtual:design-engine types`);
  }

  console.log("Client build:");
  run("pnpm", ["exec", "vite", "build"], appDir);
  const generatedCSS = readFileSync(join(appDir, "src/design-engine/css/generated.css"), "utf-8");
  check(generatedCSS.includes("--colors-ink:#123456"), "generated.css has the app's color token");
  check(generatedCSS.includes("{color:var(--colors-ink)}"), "generated.css has the client entry's inline style");
  check(generatedCSS.includes(":hover::after{content:''}"), "generated.css joins nested \"&\" keys into one selector");
  check(
    generatedCSS.includes("@media (width >= 768px){@media (prefers-reduced-motion: reduce){"),
    "generated.css nests a nested alias's at-rules in the order written",
  );

  console.log("SSR build:");
  run("pnpm", ["exec", "vite", "build", "--ssr", "src/entry-server.ts", "--outDir", "dist-ssr"], appDir);
  const serverBundle = readFileSync(join(appDir, "dist-ssr/entry-server.js"), "utf-8");
  check(!serverBundle.includes("from \"@thega/design-engine\""), "the SSR bundle includes the package rather than importing it");
  const html = run("node", ["--input-type=module", "-e",
    "import { render } from \"./dist-ssr/entry-server.js\"; process.stdout.write(render());"], appDir);
  check(html === "<div class=\"padding_size-3\"></div>", "the SSR bundle runs in Node and renders the class");

  // The installed dsngn bin runs dist/cli.js, which needs the templates in the tarball. The folder sits inside the
  // app, so the config that `init` writes resolves @thega/design-engine from the app's node_modules.
  console.log("dsngn CLI:");
  const templatesApp = join(appDir, "templates-app");
  mkdirSync(templatesApp);
  const bin = join(appDir, "node_modules/.bin/dsngn");
  run(bin, ["init", "--imports", "relative", "--design-engine-directory", "src/design-engine",
    "--components-directory", "src/components"], templatesApp);
  check(readFileSync(join(templatesApp, "design-engine.config.ts"), "utf-8").includes("imports: \"relative\""), "init writes the config");
  run(bin, ["copy", "templates"], templatesApp);
  const copiedTheme = readFileSync(join(templatesApp, "src/design-engine/styles/theme.ts"), "utf-8");
  check(copiedTheme === readFileSync(join(packageDir, "templates/styles/theme.ts"), "utf-8"), "copy templates copies the templates");
  check(run(bin, ["diff", "templates"], templatesApp).includes("match the current templates"), "diff templates reads the config");
  check(!existsSync(join(appDir, "node_modules/.bin/design-engine")), "the package has no design-engine bin");

  // The component targets read registry.json and components/ from the tarball. templates-app has the Design Engine
  // set up, so `copy buttons` works there. Its config sets imports to "relative", so the copy imports the folders by
  // relative paths in place of the master copy's aliases.
  run(bin, ["copy", "buttons"], templatesApp);
  const copiedButton = readFileSync(join(templatesApp, "src/components/buttons/Button.tsx"), "utf-8");
  const masterButton = readFileSync(join(packageDir, "components/buttons/Button.tsx"), "utf-8")
    .replace("from \"@/design-engine\"", "from \"../../design-engine\"")
    .replace("from \"@/components/types\"", "from \"../types\"");
  check(copiedButton === masterButton, "copy buttons copies a component, with relative imports");
  check(run(bin, ["diff", "buttons"], templatesApp).includes("match the master copy"), "diff buttons compares the component");
  check(run(bin, ["diff", "components"], templatesApp).includes("match the master copy"), "diff components compares the copies");

  // An edited copy shows up in the diff, so the diffs really read the master copy in the tarball.
  writeFileSync(join(templatesApp, "src/components/buttons/Button.tsx"), `${copiedButton}// Edited by test:pack.\n`, "utf-8");
  check(run(bin, ["diff", "buttons"], templatesApp).includes("// Edited by test:pack."), "diff buttons shows an edited copy");

  // The README's "Trying an unreleased change in an app": an app linked to this repo loads the TypeScript source in
  // src/, because the unpacked package.json points its exports there. Vite's default config loader leaves the linked
  // package to Node, which runs .ts files itself (Node 22.18 or later) but doesn't turn a "./builder.js" import into
  // builder.ts, so src/ imports its own files with .ts names. No --configLoader flag: Vite deprecated "runner".
  console.log("Linked app:");
  check(
    process.features.typescript !== undefined && process.features.typescript !== false,
    `Node ${process.version} runs TypeScript files, which a linked app needs (Node 22.18 or later)`,
  );
  const linkedAppDir = join(tempDir, "linked-app");
  for (const [path, lines] of Object.entries(appFiles)) {
    mkdirSync(dirname(join(linkedAppDir, path)), { recursive: true });
    writeFileSync(join(linkedAppDir, path), lines.join("\n"), "utf-8");
  }
  writeFileSync(join(linkedAppDir, "package.json"), JSON.stringify({
    name: "design-engine-linked-app",
    private: true,
    type: "module",
    packageManager,
    dependencies: { "@thega/design-engine": `link:${packageDir}` },
    devDependencies: { vite: viteVersion, vitest: vitestVersion },
  }, null, 2));
  // Vitest loads the same vite.config.ts, so this test fails if the linked package can't load without the flag.
  writeFileSync(join(linkedAppDir, "src/linked.test.ts"), [
    "import { expect, test } from \"vitest\";",
    "import { classNames } from \"virtual:design-engine\";",
    "",
    "test(\"the plugin serves virtual:design-engine\", () => {",
    "  expect(Array.isArray(classNames)).toBe(true);",
    "});",
    "",
  ].join("\n"), "utf-8");
  run("pnpm", ["install", "--prefer-offline"], linkedAppDir);
  run("pnpm", ["exec", "vite", "build"], linkedAppDir);
  check(
    readFileSync(join(linkedAppDir, "src/design-engine/css/generated.css"), "utf-8").includes("--colors-ink:#123456"),
    "vite build works in an app linked to this repo, with no --configLoader flag",
  );
  // Vitest colors its summary in CI (but not when it detects an AI agent), and the color codes sit between "Tests" and
  // "1 passed", so strip them before matching.
  const vitestOutput = stripVTControlCharacters(run("pnpm", ["exec", "vitest", "run"], linkedAppDir));
  const vitestPassed = /Tests\s+1 passed/.test(vitestOutput);
  check(
    vitestPassed,
    vitestPassed
      ? "vitest run works in an app linked to this repo, with no --configLoader flag"
      : `vitest run works in an app linked to this repo, with no --configLoader flag (output:\n${vitestOutput})`,
  );

  passed = true;
  console.log("test:pack passed.");
}
catch (error) {
  // execFileSync errors carry the command's output.
  console.error(error.stderr || error.stdout || "");
  console.error(error.message);
  console.error(`The temporary app is kept at ${tempDir}`);
  process.exitCode = 1;
}
finally {
  // pnpm pack runs the build, so remove the dist/ it leaves in the package.
  rmSync(join(packageDir, "dist"), { recursive: true, force: true });
  if (plantedGeneratedCSS) rmSync(templatesGeneratedCSS, { force: true });
  if (passed) rmSync(tempDir, { recursive: true, force: true });
}

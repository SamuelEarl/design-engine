// Checks the package the way an app installs it from npm. It packs the package, installs the tarball into a
// temporary app outside the workspace, and runs a client build and an SSR build there. In the workspace the
// package is linked, so Vite treats it as source, and the unit tests can't catch a bug that only shows when the
// package sits in node_modules, such as Node loading css.js and failing on its virtual:design-engine import.
//
// Run it with `pnpm test:pack`. It needs the pnpm store or registry access to install vite and typescript.
// It keeps the temporary app when a check fails, so you can look at it.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";

const packageDir = resolve(import.meta.dirname, "..");
const require = createRequire(join(packageDir, "package.json"));

// The app installs the same vite and typescript the package is tested with, and the workspace's pnpm.
const viteVersion = require("vite/package.json").version;
const typescriptVersion = require("typescript/package.json").version;
const { packageManager } = JSON.parse(readFileSync(join(packageDir, "package.json"), "utf-8"));

// A small app with its own theme, base, and css() calls, a client entry, and an SSR entry.
const appFiles = {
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

const tempDir = mkdtempSync(join(tmpdir(), "design-engine-pack-"));
const appDir = join(tempDir, "app");
let passed = false;

try {
  console.log("Packing @thega/design-engine...");
  run("pnpm", ["pack", "--pack-destination", tempDir], packageDir);
  const tarball = readdirSync(tempDir).find((name) => name.endsWith(".tgz"));
  check(tarball !== undefined, "pnpm pack wrote a tarball");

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
  // app, so the config that `copy templates` writes resolves @thega/design-engine from the app's node_modules.
  console.log("dsngn CLI:");
  const templatesApp = join(appDir, "templates-app");
  mkdirSync(templatesApp);
  const bin = join(appDir, "node_modules/.bin/dsngn");
  run(bin, ["copy", "templates"], templatesApp);
  const copiedTheme = readFileSync(join(templatesApp, "src/design-engine/styles/theme.ts"), "utf-8");
  check(copiedTheme === readFileSync(join(packageDir, "templates/styles/theme.ts"), "utf-8"), "copy templates copies the templates");
  check(readFileSync(join(templatesApp, "design-engine.config.ts"), "utf-8").includes("defineConfig"), "copy templates writes the config");
  check(run(bin, ["diff", "templates"], templatesApp).includes("match the current templates"), "diff templates reads the config");
  check(!existsSync(join(appDir, "node_modules/.bin/design-engine")), "the package has no design-engine bin");

  // The installed fanny-pack bin runs dist/fanny-pack/cli.js, which reads registry.json and components/ from the
  // tarball. templates-app has the Design Engine set up, so add works there.
  console.log("fanny-pack CLI:");
  const fannyPack = join(appDir, "node_modules/.bin/fanny-pack");
  run(fannyPack, ["add", "buttons"], templatesApp);
  const copiedButton = readFileSync(join(templatesApp, "src/components/buttons/Button.tsx"), "utf-8");
  const masterButton = readFileSync(join(packageDir, "components/buttons/Button.tsx"), "utf-8");
  check(copiedButton === masterButton, "add copies a component");
  check(run(fannyPack, ["diff", "--all"], templatesApp).includes("match the master copy"), "diff --all compares the copies");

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
  if (passed) rmSync(tempDir, { recursive: true, force: true });
}

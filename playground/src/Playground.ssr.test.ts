// @vitest-environment node
import { createServer as createHttpServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createServer, type ViteDevServer } from "vite";
import registry from "../../registry.json";

// Apps server-render the components, so the playground does too. This test starts the playground's own Vite dev
// server, the same one `pnpm dev` runs, and asks it for the page. Vitest compiles Solid for tests without
// hydration, so it can't render the page the way a server does: the dev server can. The browser's hydration of
// this page isn't tested here, because there is no browser: see the docs' playground section.

let vite: ViteDevServer;
let http: Server;
let html: string;
let status: number;

beforeAll(async () => {
  vite = await createServer({
    configFile: fileURLToPath(new URL("../vite.config.ts", import.meta.url)),
    // Vitest runs in mode "test", where the Solid plugin compiles without hydration and css() skips its check.
    // The dev server runs as `pnpm dev` does.
    mode: "development",
    server: { middlewareMode: true, hmr: false, ws: false },
    logLevel: "error",
  });
  http = createHttpServer(vite.middlewares);
  await new Promise<void>((resolve) => http.listen(0, "127.0.0.1", resolve));
  const { port } = http.address() as AddressInfo;
  const response = await fetch(`http://127.0.0.1:${port}/`, { headers: { accept: "text/html" } });
  status = response.status;
  html = await response.text();
}, 60_000);

afterAll(async () => {
  await new Promise((resolve) => http?.close(resolve));
  await vite?.close();
});

describe("the playground's server render", () => {
  it("renders the page", () => {
    expect(status).toBe(200);
    // Vite's dev server answers a server render that throws with a page that shows the error in its overlay.
    expect(html.includes("new ErrorOverlay"), "the page is Vite's error page").toBe(false);
  });

  it("renders hydratable markup", () => {
    // The hydration script, and the keys the browser matches the server's elements by.
    expect(html.includes("_$HY"), "the page has no hydration script").toBe(true);
    expect(/ _hk=/.test(html), "the page has no hydration keys").toBe(true);
  });

  // The section headings' ids, so a failure lists them rather than the whole page.
  const headingIds = () => [...html.matchAll(/<h2[^>]*\bid="([^"]+)"/g)].map(([, id]) => id);

  it.each(Object.keys(registry.components))("renders the section for the %s component", (name) => {
    expect(headingIds()).toContain(`playground-${name}`);
  });

  it.each(["at-rule-aliases", "nesting"])("renders the design engine's %s section", (name) => {
    expect(headingIds()).toContain(`playground-${name}`);
  });

  // The server and the browser sort the sections from the same list, so the sidebar the server renders links to
  // every section, in the order the sections are on the page. Different markup would fail hydration.
  it("renders a sidebar link to every section, in page order", () => {
    const nav = /<nav[^>]*\bid="playground-nav"[\s\S]*?<\/nav>/.exec(html)?.[0] ?? "";
    const linkIds = [...nav.matchAll(/<a[^>]*\bhref="#([^"]+)"/g)].map(([, id]) => id);
    const sectionIds = [...html.matchAll(/<section[^>]*\baria-labelledby="([^"]+)"/g)].map(([, id]) => id);

    expect(sectionIds).toHaveLength(Object.keys(registry.components).length + 2);
    expect(linkIds).toEqual(sectionIds);
  });
});

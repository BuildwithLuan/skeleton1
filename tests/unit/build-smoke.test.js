// Static build smoke test (task 17.3): every Vite entry page exists and each page's
// module script and stylesheet resolve to files in the repository. It does not run
// `vite build`; the CI `npm run build` step does that.
import { describe, it, expect } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

const root = process.cwd();
const config = readFileSync(resolve(root, "vite.config.js"), "utf8");
const entries = [...config.matchAll(/resolve\(root, "([^"]+\.html)"\)/g)].map((m) => m[1]);

const refs = (html, re) => [...html.matchAll(re)].map((m) => m[1]).filter((u) => !/^(https?:)?\/\//.test(u));

describe("build entry pages", () => {
  it("vite.config.js declares the four entry pages", () => {
    expect(entries.sort()).toEqual(["apps/claim/index.html", "apps/dinner/index.html", "editor/index.html", "index.html"]);
  });

  it.each(entries)("%s exists and its scripts and stylesheets resolve", (page) => {
    const file = resolve(root, page);
    expect(existsSync(file)).toBe(true);
    const html = readFileSync(file, "utf8");
    const scripts = refs(html, /<script[^>]*type="module"[^>]*src="([^"]+)"/g);
    // The landing page is static HTML and has no module script.
    if (page !== "index.html") expect(scripts.length).toBeGreaterThan(0);
    const links = refs(html, /<link[^>]*rel="stylesheet"[^>]*href="([^"]+)"/g);
    for (const u of [...scripts, ...links]) {
      expect(existsSync(resolve(dirname(file), u)), `${page} references missing ${u}`).toBe(true);
    }
  });

  it("every local page link in the landing page points at an entry page", () => {
    const html = readFileSync(resolve(root, "index.html"), "utf8");
    for (const href of refs(html, /<a[^>]*href="([^"]+)"/g)) {
      expect(entries).toContain(resolve(root, href).slice(root.length + 1));
    }
  });
});

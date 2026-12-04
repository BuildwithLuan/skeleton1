import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";

const html = (p) => readFileSync(p, "utf8");

describe("landing and editor pages", () => {
  it("landing links to the repository and the evidence index by absolute GitHub URL", () => {
    const s = html("index.html");
    expect(s).toContain('href="https://github.com/BuildwithLuan/skeleton1"');
    expect(s).toContain('href="https://github.com/BuildwithLuan/skeleton1/blob/main/docs/kiro-evidence/README.md"');
  });
  it("editor shows the demo-path hint", () => {
    expect(html("editor/index.html")).toContain("Pick a sample, pick a fixture, press Run.");
  });
  it("both apps keep a fixed live region outside #app", () => {
    for (const a of ["claim", "dinner"]) {
      const s = html(`apps/${a}/index.html`);
      expect(s).toMatch(/<div id="live"[^>]*aria-live="polite"/);
      expect(s.indexOf('id="live"')).toBeGreaterThan(s.indexOf("</main>"));
    }
  });
});

import { describe, it, expect } from "vitest";
import { CSP } from "../../scripts/csp.js";
import config from "../../vite.config.js";

const plugin = config.plugins.flat().find((p) => p && p.name === "branchkit-csp");

describe("CSP policy string", () => {
  it("forbids network, plugins and base rewriting", () => {
    expect(CSP).toContain("connect-src 'none'");
    expect(CSP).toContain("object-src 'none'");
    expect(CSP).toContain("base-uri 'none'");
  });
  it("has no eval, wildcard or inline script allowance", () => {
    expect(CSP).not.toContain("'unsafe-eval'");
    expect(CSP).not.toMatch(/(^|\s)\*(\s|;|$)/);
    const script = CSP.split("; ").find((d) => d.startsWith("script-src"));
    expect(script).toBe("script-src 'self'");
  });
  it("does not use frame-ancestors, which <meta> ignores", () => {
    expect(CSP).not.toContain("frame-ancestors");
  });
});

describe("CSP build plugin", () => {
  it("exists and applies only to build", () => {
    expect(plugin).toBeDefined();
    expect(plugin.apply).toBe("build");
  });
  it("inserts the meta tag as the first child of <head>", () => {
    const out = plugin.transformIndexHtml("<html><head>\n<meta charset=\"utf-8\"></head><body></body></html>");
    expect(out).toMatch(/<head>\s*<meta http-equiv="Content-Security-Policy" content="[^"]+">/);
    expect(out.indexOf("Content-Security-Policy")).toBeLessThan(out.indexOf("charset"));
    expect(out).toContain(CSP);
  });
});

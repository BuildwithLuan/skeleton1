import { defineConfig } from "vite";
import { resolve, join, extname } from "node:path";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { isInsideDir } from "./scripts/path-inside.js";
import { CSP } from "./scripts/csp.js";

const root = import.meta.dirname;
const mediaDir = resolve(root, "node_modules/blockly/media");
const MIME = { ".svg": "image/svg+xml", ".png": "image/png", ".gif": "image/gif" };

// Blockly loads its sprites, cursors and sounds from a media folder next to the
// build. Serve it in dev at /media/ and copy it into dist/media/ on build.
function blocklyMedia() {
  return {
    name: "branchkit-blockly-media",
    configureServer(server) {
      server.middlewares.use("/media", (req, res, next) => {
        let file;
        try { file = join(mediaDir, decodeURIComponent((req.url ?? "/").split("?")[0])); } catch { return next(); }
        if (!isInsideDir(mediaDir, file) || !statSync(file, { throwIfNoEntry: false })?.isFile()) return next();
        res.setHeader("Content-Type", MIME[extname(file)] ?? "application/octet-stream");
        res.end(readFileSync(file));
      });
    },
    generateBundle() {
      for (const name of readdirSync(mediaDir)) {
        this.emitFile({ type: "asset", fileName: `media/${name}`, source: readFileSync(join(mediaDir, name)) });
      }
    },
  };
}

// Adds a Content-Security-Policy <meta> to every built page. Build only: the dev
// server needs inline HMR scripts and a WebSocket.
function cspMeta() {
  return {
    name: "branchkit-csp",
    apply: "build",
    transformIndexHtml(html) {
      return html.replace(/<head>/i, `<head>\n    <meta http-equiv="Content-Security-Policy" content="${CSP}">`);
    },
  };
}

// One static entry per page: landing page, editor, claim app, dinner app.
export default defineConfig({
  base: process.env.BRANCHKIT_BASE ?? "./",
  plugins: [blocklyMedia(), cspMeta()],
  build: {
    rollupOptions: {
      input: {
        index: resolve(root, "index.html"),
        editor: resolve(root, "editor/index.html"),
        claim: resolve(root, "apps/claim/index.html"),
        dinner: resolve(root, "apps/dinner/index.html"),
      },
    },
  },
});

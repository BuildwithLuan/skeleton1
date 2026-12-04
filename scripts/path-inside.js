// Path containment check for the dev server's /media route (used by vite.config.js).
import { relative, isAbsolute, sep } from "node:path";

/**
 * True when `file` is a path strictly inside the directory `dir`. A sibling whose name starts with the
 * directory's name (".../media-evil/x" next to ".../media") is outside, and so is the directory itself.
 * Both arguments must already be resolved or joined paths.
 * @param {string} dir
 * @param {string} file
 */
export function isInsideDir(dir, file) {
  const rel = relative(dir, file);
  return rel !== "" && rel !== ".." && !rel.startsWith(`..${sep}`) && !isAbsolute(rel);
}

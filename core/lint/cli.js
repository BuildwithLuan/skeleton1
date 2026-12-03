// `npm run lint:flows`: lint every *.json file in flows/ (or the files named as arguments).
// Prints machine-readable JSON; exit code 1 on any schema failure or Finding, else 0.
import { readFileSync, readdirSync } from "node:fs";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { validateFlow } from "../schema/index.js";
import { lint } from "./index.js";

export function lintFile(file) {
  let json;
  try {
    json = JSON.parse(readFileSync(file, "utf8"));
  } catch (e) {
    return { file, schemaError: { path: "$", message: `cannot read or parse JSON: ${e.message}` }, findings: [] };
  }
  const v = validateFlow(json);
  if (!v.ok) return { file, schemaError: v.error, findings: [] };
  return { file, findings: lint(v.flow) };
}

export function main(argv) {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
  const files = argv.length > 0 ? argv : readdirSync(join(root, "flows")).filter((f) => f.endsWith(".json")).sort().map((f) => join(root, "flows", f));
  const results = files.map(lintFile);
  const findingCount = results.reduce((n, r) => n + r.findings.length, 0);
  const schemaFailures = results.filter((r) => r.schemaError).length;
  const report = { findingCount, schemaFailures, files: results };
  console.log(JSON.stringify(report, null, 2));
  return findingCount > 0 || schemaFailures > 0 ? 1 : 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2));
}

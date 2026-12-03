// Lint panel model: schema first (a schema failure is not a Finding), then L1-L5.
import { validateFlow } from "../../core/schema/index.js";
import { lint } from "../../core/lint/index.js";

/** @returns {{schemaError:{path:string,message:string}|null, findings:object[]}} */
export function lintReport(flow) {
  const v = validateFlow(flow);
  if (!v.ok) return { schemaError: v.error, findings: [] };
  return { schemaError: null, findings: lint(v.flow) };
}

// Export, import and browser storage over one format: validated Flow JSON.
import { validateFlow } from "../../core/schema/index.js";

export const STORAGE_KEY = "branchkit.editor.flow";

export const serializeFlow = (flow) => JSON.stringify(flow, null, 2);

/** Parse text and validate with core/schema. Never throws. */
export function parseFlowText(text) {
  let json;
  try { json = JSON.parse(text); } catch (e) { return { ok: false, error: `not valid JSON: ${e.message}` }; }
  const v = validateFlow(json);
  if (!v.ok) return { ok: false, error: `${v.error.path}: ${v.error.message}` };
  // Keep the raw JSON (it may carry the editor-only `conditionText`); it has been validated.
  return { ok: true, flow: json };
}

/** Download as a file. Browser only. */
export function exportFlowFile(flow, doc = document) {
  const blob = new Blob([serializeFlow(flow)], { type: "application/json" });
  const a = doc.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `${flow.flowId || "flow"}.flow.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export function saveToStorage(storage, flow) {
  const v = validateFlow(flow);
  if (!v.ok) return { ok: false, error: `${v.error.path}: ${v.error.message}` };
  storage.setItem(STORAGE_KEY, serializeFlow(flow));
  return { ok: true };
}

export function restoreFromStorage(storage) {
  const text = storage.getItem(STORAGE_KEY);
  if (text === null || text === undefined) return { ok: false, error: "nothing saved in this browser yet" };
  return parseFlowText(text);
}

// Resolve_Missing_Input: shared by both apps. Reads what the Engine says is
// missing and sends an answer back through core/engine.applyEdit.
import { applyEdit } from "../../core/engine/index.js";
import { known, isIsoDate, looksLikeIsoDate } from "../../core/model/index.js";

/** Missing fact ids named on the Stop_Request_Input trace entry (empty if none reached). */
export function listOutstanding(result, flow) {
  const entry = [...result.trace].reverse().find((t) => Array.isArray(t.missing));
  if (!entry) return [];
  return entry.missing.map((factId) => {
    const block = flow ? Object.values(flow.blocks).find((b) => b.type === "Ask_Fact" && b.id === factId) : undefined;
    return { factId, prompt: block?.prompt ?? factId };
  });
}

/** Typed literal from entered text: ISO date or string. */
const literalFromText = (text) => (isIsoDate(text) ? { kind: "date", value: text } : { kind: "string", value: text });

/**
 * Reject empty or whitespace-only answers (case unchanged), else applyEdit.
 * @returns {{ok:true, result:object}|{ok:false, error:string}}
 */
export function submit(flow, result, factId, answer, evidenceRefs = ["entered-by-user"]) {
  if (typeof answer !== "string" || answer.trim() === "") {
    return { ok: false, error: "An answer is required. Nothing was changed." };
  }
  const text = answer.trim();
  if (looksLikeIsoDate(text) && !isIsoDate(text)) {
    return { ok: false, error: `"${text}" is not a calendar date. Use YYYY-MM-DD with a real month and day. Nothing was changed.` };
  }
  return { ok: true, result: applyEdit(flow, result, factId, known(literalFromText(text), evidenceRefs)) };
}

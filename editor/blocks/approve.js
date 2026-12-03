// Approval gate for If expressions. The approved field is written only through
// this function's success result. Plain words are converted to grammar text by
// Kiro at authoring time; nothing here calls a model.
import { parse } from "../../core/expr/index.js";

/** @returns {{ok:true, expression:string}|{ok:false, message:string}} */
export function approveExpression(draft) {
  const text = typeof draft === "string" ? draft.trim() : "";
  if (text === "") return { ok: false, message: "enter an expression to approve" };
  const p = parse(text);
  if (!p.ok) {
    const pos = p.error.position !== undefined ? ` at position ${p.error.position}` : "";
    return { ok: false, message: `does not parse${pos}: ${p.error.message}` };
  }
  return { ok: true, expression: text };
}

import { parse } from "../expr/index.js";
import { conflictKey } from "../engine/run.js";

export function exprFactIds(e, acc = []) {
  if (e.type === "And" || e.type === "Or") { exprFactIds(e.left, acc); exprFactIds(e.right, acc); }
  else if (e.type === "Not") exprFactIds(e.operand, acc);
  else if (!acc.includes(e.factId)) acc.push(e.factId);
  return acc;
}

/** Fact ids a block reads: expression facts for If, `${factId}@${source}` keys for Conflict_Check. */
export function factsUsedBy(block) {
  if (block.type === "If") {
    if (block.expression.trim() === "") return [];
    const p = parse(block.expression);
    return p.ok ? exprFactIds(p.expr) : [];
  }
  if (block.type === "Conflict_Check") return block.sources.map((s) => conflictKey(block.factId, s));
  return [];
}

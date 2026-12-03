import { parse, factIdsOf } from "../expr/index.js";
import { conflictKey } from "../engine/run.js";

/** Fact ids a block reads: expression facts for If, `${factId}@${source}` keys for Conflict_Check. */
export function factsUsedBy(block) {
  if (block.type === "If") {
    if (block.expression.trim() === "") return [];
    const p = parse(block.expression);
    return p.ok ? factIdsOf(p.expr) : [];
  }
  if (block.type === "Conflict_Check") return block.sources.map((s) => conflictKey(block.factId, s));
  return [];
}

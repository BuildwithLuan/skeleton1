import { run } from "./run.js";

/**
 * Single atomic entry point for any Fact change. Builds a wholly new result:
 * inputRevision + 1, review null (no record can match the new revision),
 * status and trace recomputed. The prior result is never mutated; if `run`
 * throws, the caller still holds the prior result.
 * The flow is passed explicitly because a result carries only flowId/flowVersion.
 */
export function applyEdit(flow, result, factId, newFact) {
  const facts = { ...result.facts, [factId]: newFact };
  return run(flow, facts, {
    packId: result.packId,
    packVersion: result.packVersion,
    inputRevision: result.inputRevision + 1,
    review: null,
  });
}

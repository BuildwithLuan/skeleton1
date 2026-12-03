import { Status, makeReviewRecord } from "../model/index.js";

export const REVIEWED_LABEL = "Reviewed: a human acknowledged this result. This records a review, not a decision.";

/**
 * The only producer of REVIEWED.
 * @returns {{ok:true, result:object}|{ok:false, error:{kind:"AckError", reason:"NOT_READY"|"EMPTY_ACKNOWLEDGER", message:string}}}
 */
export function acknowledge(result, acknowledgedBy) {
  if (result.status !== Status.READY) {
    return { ok: false, error: { kind: "AckError", reason: "NOT_READY", message: `cannot acknowledge a result with status ${result.status}` } };
  }
  if (typeof acknowledgedBy !== "string" || acknowledgedBy.trim() === "") {
    return { ok: false, error: { kind: "AckError", reason: "EMPTY_ACKNOWLEDGER", message: "acknowledgedBy must be a non-empty string" } };
  }
  return {
    ok: true,
    result: {
      ...result,
      status: Status.REVIEWED,
      review: makeReviewRecord(acknowledgedBy, result.inputRevision, result.packVersion, result.flowVersion),
    },
  };
}
